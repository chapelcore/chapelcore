// build-release.mjs — build the release archive a deploy uploads to the host.
// Why: what the server runs must be exactly what CI built and tested: only tracked files, the
// API's production dependencies, the frontends built for this environment's addresses, no
// tests, no secrets and no symbolic links (phase-1.md §6.7, R14). Doing it in one script lets
// CI and a developer build the same archive, and lets small fixtures test every rule.
// How it connects: `pnpm deploy:build --env test|production` runs main() below, which reads
// CHAPELCORE_API_BASE, CHAPELCORE_SITE_NAME, CHAPELCORE_SITE_LOGO, CHAPELCORE_DEPLOY_WEB and
// RELEASE_ID and writes `dist/deploy/<id>.tar.gz`, a copy of server.sh and `checksums.sha256` (which lists both). The
// deploy workflow (deploy.yml) uploads all three; server.sh unpacks the archive and makes the
// links; check-archive.mjs inspects the result. Every other function here is pure over a folder, so the tests call it
// with fixtures instead of running Composer or Nuxt.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import console from 'node:console';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';

/** `<UTC time>-<12-character commit>`: the folder under releases/, the RELEASE file, /health. */
export const RELEASE_ID_PATTERN = /^[0-9]{8}T[0-9]{6}Z-[0-9a-f]{12}$/;

const TARGETS = ['test', 'production'];

/** GNU tar reads options from this variable; an empty one keeps the archive what we expect. */
const TAR_ENV = { ...process.env, TAR_OPTIONS: '' };

/** The API's folder, where the release keeps it (the repository's own shape, §10). */
const API = 'apps/api/laravel';

/** What `git ls-files` lists for the stage: the API and the path packages its Composer file names. */
const STAGED_PATHS = [API, 'libs/php/native/core', 'libs/shared/contract'];

/**
 * The files of each path package that the API reads at run time. The contract is a dev
 * dependency (its schemas only feed tests), so only the core is needed. A link to any other
 * package stops the build instead of copying a whole package with its tests and `vendor/`.
 */
const RUNTIME_FILES = { core: ['composer.json', 'src'] };

/** What search engines are told on a test site, and in every environment's admin (§6.7 item 6). */
const NOINDEX_HTACCESS = `# Written by scripts/deploy/build-release.mjs: keeps search engines out of this site.
<IfModule mod_headers.c>
  Header always set X-Robots-Tag "noindex"
</IfModule>
`;
const DISALLOW_ROBOTS = 'User-agent: *\nDisallow: /\n';

/**
 * The only name Libby's logo may stand beside: the Nazarene logo is never built next to another
 * church's name (phase-2.md §6.5). The web's build-settings.ts has the same rule.
 */
const LIBBY_NAME = 'Libby Church of the Nazarene';

// ── Settings and ids ────────────────────────────────────────────────────────

/**
 * Read the command line and the environment variables into the build's settings.
 *
 * @param {string[]} argv the arguments after the script's name
 * @param {Record<string, string | undefined>} env
 */
export function parseSettings(argv, env) {
  let target = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--env') {
      i += 1;
      target = argv[i] ?? null;
    } else {
      throw new Error(`Unknown argument ${argv[i]}. Usage: --env test|production`);
    }
  }
  if (target === null || !TARGETS.includes(target)) {
    throw new Error('--env is required: test or production');
  }

  const apiBase = (env.CHAPELCORE_API_BASE ?? '').trim();
  if (apiBase === '') {
    throw new Error('CHAPELCORE_API_BASE is not set: the admin is built for this API address');
  }

  const web = env.CHAPELCORE_DEPLOY_WEB;
  if (web !== undefined && web !== 'true' && web !== 'false') {
    throw new Error(`CHAPELCORE_DEPLOY_WEB is "${web}": use true or false`);
  }

  const siteName = (env.CHAPELCORE_SITE_NAME ?? '').trim() || null;
  const siteLogo = (env.CHAPELCORE_SITE_LOGO ?? '').trim() || null;
  if (siteLogo !== null && siteLogo !== 'libby') {
    throw new Error(`CHAPELCORE_SITE_LOGO is "${siteLogo}": use libby, or leave it empty`);
  }
  if (siteLogo === 'libby' && siteName !== LIBBY_NAME) {
    throw new Error(`CHAPELCORE_SITE_LOGO=libby needs CHAPELCORE_SITE_NAME="${LIBBY_NAME}"`);
  }

  const releaseId = env.RELEASE_ID ?? null;
  if (releaseId !== null && !RELEASE_ID_PATTERN.test(releaseId)) {
    throw new Error(
      `RELEASE_ID is "${releaseId}": it must look like 20261210T181500Z-a32ece2f1c3b`,
    );
  }

  return {
    target,
    apiBase,
    siteName,
    siteLogo,
    deployWeb: web === 'true',
    releaseId,
  };
}

/**
 * @param {Date} when
 * @param {string} commit the first 12 characters of the commit
 */
export function releaseIdFor(when, commit) {
  if (!/^[0-9a-f]{12}$/.test(commit)) {
    throw new Error(`The commit must be 12 lowercase hex characters, not "${commit}"`);
  }
  const time = when
    .toISOString()
    .replace(/\.\d+Z$/, 'Z')
    .replace(/[-:]/g, '');
  return `${time}-${commit}`;
}

// ── Tracked files ───────────────────────────────────────────────────────────

/**
 * Read `git ls-files -s -z` output.
 *
 * @param {string} output
 * @returns {{ mode: string, path: string }[]}
 */
export function parseLsFiles(output) {
  return output
    .split('\x00')
    .filter((record) => record !== '')
    .map((record) => {
      const found = /^(\d{6}) [0-9a-f]+ \d\t(.+)$/s.exec(record);
      if (found === null) {
        throw new Error(`Unexpected line from git ls-files: ${record}`);
      }
      return { mode: found[1], path: found[2] };
    });
}

/**
 * The files git tracks under these folders. Nothing ignored and nothing untracked is listed.
 *
 * @param {string} repository
 * @param {string[]} paths
 */
export function trackedFiles(repository, paths) {
  const output = execFileSync('git', ['-C', repository, 'ls-files', '-s', '-z', '--', ...paths], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return parseLsFiles(output);
}

/**
 * The files under these folders that differ from the commit, or that git doesn't know. A build
 * copies the working tree, so any of them would put work into the archive that no commit holds.
 *
 * @param {string} repository
 * @param {string[]} paths
 * @returns {string[]}
 */
export function dirtyPaths(repository, paths) {
  const output = execFileSync(
    'git',
    ['-C', repository, 'status', '--porcelain', '-z', '--', ...paths],
    {
      encoding: 'utf8',
    },
  );
  return output
    .split('\x00')
    .filter((record) => record !== '')
    .map((record) => record.slice(3));
}

/**
 * Copy tracked files to `destination`, keeping their paths. Git, not the working tree, says
 * which files are executable.
 *
 * @param {string} repository
 * @param {{ mode: string, path: string }[]} files
 * @param {string} destination
 * @returns {Set<string>} the paths git marks executable
 */
export function copyTracked(repository, files, destination) {
  const executables = new Set();
  for (const { mode, path } of files) {
    const source = resolve(repository, path);
    if (relative(repository, source).startsWith('..')) {
      throw new Error(`${path} is outside the repository`);
    }
    if (mode === '120000') {
      throw new Error(`${path} is a symbolic link in git; the release holds none`);
    }
    if (!lstatSync(source).isFile()) {
      throw new Error(`${path} is not a regular file in the working tree`);
    }
    const target = join(destination, path);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
    if (mode === '100755') {
      executables.add(path);
    }
  }
  return executables;
}

/**
 * Whether a file of the API stays out of the release: its tests, the storage folder (the
 * server links a shared one), tool configuration and every top-level .env file.
 *
 * @param {string} path relative to the API's folder
 */
export function isApiFileExcluded(path) {
  const [first] = path.split('/');
  if (first === 'storage' || first === 'tests') {
    return true;
  }
  if (['phpunit.xml', 'phpstan.neon', 'pint.json'].includes(path)) {
    return true;
  }
  return !path.includes('/') && (path === '.env' || path.startsWith('.env.'));
}

// ── Symbolic links ──────────────────────────────────────────────────────────

/**
 * Every symbolic link under `root`, as sorted relative paths. Links are not followed.
 *
 * @param {string} root
 * @param {string} [at]
 * @returns {string[]}
 */
export function findSymlinks(root, at = '') {
  const found = [];
  for (const entry of readdirSync(join(root, at), { withFileTypes: true })) {
    const path = `${at}${entry.name}`;
    if (entry.isSymbolicLink()) {
      found.push(path);
    } else if (entry.isDirectory()) {
      found.push(...findSymlinks(root, `${path}/`));
    }
  }
  return found.sort();
}

/** @param {string} root */
export function assertNoSymlinks(root) {
  const found = findSymlinks(root);
  if (found.length > 0) {
    throw new Error(`The release would contain symbolic links:\n  ${found.join('\n  ')}`);
  }
}

// ── The API's vendor folder ─────────────────────────────────────────────────

/**
 * Replace each link in `vendor/chapelcore/` (Composer's path packages, R14) with a copy of the
 * package's runtime files, so the release holds no tests and no dev `vendor/` of its own.
 *
 * @param {string} vendorDir
 */
export function replacePathPackages(vendorDir) {
  const folder = join(vendorDir, 'chapelcore');
  if (!existsSync(folder)) {
    return;
  }
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isSymbolicLink()) {
      continue;
    }
    const files = RUNTIME_FILES[entry.name];
    if (files === undefined) {
      throw new Error(
        `vendor/chapelcore/${entry.name} is a link and has no list of runtime files in build-release.mjs`,
      );
    }
    const link = join(folder, entry.name);
    const source = realpathSync(link);
    const copy = join(folder, `${entry.name}.copy`);
    for (const file of files) {
      cpSync(join(source, file), join(copy, file), { recursive: true });
    }
    unlinkSync(link);
    renameSync(copy, link);
  }
}

/**
 * Remove `vendor/bin`: Composer's proxy scripts for developer tools, which nothing on the host
 * runs. This leaves `artisan` as the only executable file.
 *
 * @param {string} vendorDir
 */
export function dropVendorBin(vendorDir) {
  rmSync(join(vendorDir, 'bin'), { recursive: true, force: true });
}

// ── Assembling the release ──────────────────────────────────────────────────

/**
 * Give every folder 755 and every file 644, except the paths in `executables` (755).
 *
 * @param {string} root
 * @param {Set<string>} executables paths relative to `root`
 * @param {string} [at]
 */
function normalizeModes(root, executables, at = '') {
  chmodSync(join(root, at), 0o755);
  for (const entry of readdirSync(join(root, at), { withFileTypes: true })) {
    const path = `${at}${entry.name}`;
    if (entry.isDirectory()) {
      normalizeModes(root, executables, `${path}/`);
    } else {
      chmodSync(join(root, path), executables.has(path) ? 0o755 : 0o644);
    }
  }
}

/**
 * Put a frontend's build into the release, with its RELEASE file.
 *
 * @param {string} buildDir the build's `.output/public`
 * @param {string} destination
 * @param {string} releaseId
 */
function addFrontend(buildDir, destination, releaseId) {
  cpSync(buildDir, destination, { recursive: true });
  writeFileSync(join(destination, 'RELEASE'), `${releaseId}\n`);
}

/**
 * Assemble the release folder from a staged API, the frontends' builds and version.json.
 * Nothing is written if an input is wrong, and the folder is removed again if a step fails.
 *
 * @param {object} input
 * @param {string} input.stageDir holds `apps/api/laravel`, installed with production dependencies
 * @param {string} input.adminDir the admin's `.output/public`
 * @param {string | null} input.webDir the site's `.output/public`, or null for no site
 * @param {string} input.versionFile
 * @param {Set<string>} input.executables paths (relative to the release) that get mode 755
 * @param {string} input.out the release folder to create
 * @param {string} input.releaseId
 * @param {'test' | 'production'} input.target
 */
export function assembleRelease({
  stageDir,
  adminDir,
  webDir,
  versionFile,
  executables,
  out,
  releaseId,
  target,
}) {
  if (existsSync(out)) {
    throw new Error(`${out} already exists`);
  }
  const stageApi = join(stageDir, API);
  const inputs = [
    ['the API', stageApi],
    ['the admin build', adminDir],
    ...(webDir === null ? [] : [['the site build', webDir]]),
  ];
  for (const [, folder] of inputs) {
    assertNoSymlinks(folder);
  }
  for (const [name, folder] of inputs.slice(1)) {
    for (const own of ['.htaccess', 'RELEASE']) {
      if (existsSync(join(folder, own))) {
        throw new Error(`${name} already has a ${own}; the release build writes its own`);
      }
    }
  }

  try {
    mkdirSync(join(out, API), { recursive: true });
    cpSync(stageApi, join(out, API), {
      recursive: true,
      filter: (source) => !isApiFileExcluded(relative(stageApi, source)),
    });
    copyFileSync(versionFile, join(out, 'version.json'));
    writeFileSync(join(out, 'RELEASE'), `${releaseId}\n`);

    addFrontend(adminDir, join(out, 'admin'), releaseId);
    writeFileSync(join(out, 'admin/.htaccess'), NOINDEX_HTACCESS);

    if (webDir !== null) {
      addFrontend(webDir, join(out, 'web'), releaseId);
    }
    if (target === 'test') {
      if (webDir !== null) {
        writeFileSync(join(out, 'web/.htaccess'), NOINDEX_HTACCESS);
        writeFileSync(join(out, 'web/robots.txt'), DISALLOW_ROBOTS);
      }
      writeFileSync(join(out, API, 'public/robots.txt'), DISALLOW_ROBOTS);
    }

    assertNoSymlinks(out);
    normalizeModes(out, executables);
  } catch (error) {
    rmSync(out, { recursive: true, force: true });
    throw error;
  }
}

// ── The archive ─────────────────────────────────────────────────────────────

/**
 * Pack the release folder with GNU tar: sorted names, owner root, folders 755 and files 644
 * (755 where the file is already executable). There's no fixed timestamp, so OPcache on the
 * host sees new modification times (R45).
 *
 * @param {object} input
 * @param {string} input.releaseDir
 * @param {string} input.archivePath
 */
export function createArchive({ releaseDir, archivePath }) {
  if (existsSync(archivePath)) {
    throw new Error(`${archivePath} already exists`);
  }
  const partial = `${archivePath}.partial`;
  try {
    execFileSync(
      'tar',
      [
        '--sort=name',
        '--owner=0',
        '--group=0',
        '--numeric-owner',
        '--mode=u=rwX,go=rX',
        '-czf',
        partial,
        '-C',
        releaseDir,
        '.',
      ],
      { env: TAR_ENV },
    );
    renameSync(partial, archivePath);
  } catch (error) {
    rmSync(partial, { force: true });
    throw error;
  }
}

/** SHA-256 of a file, as hex. @param {string} file */
export function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

/**
 * Write a file `sha256sum -c` accepts, run from the files' folder.
 *
 * @param {string[]} files
 * @param {string} checksumsPath
 */
export function writeChecksums(files, checksumsPath) {
  const lines = files.map((file) => `${sha256(file)}  ${basename(file)}\n`);
  writeFileSync(checksumsPath, lines.join(''));
}

// ── The build ───────────────────────────────────────────────────────────────

const root = fileURLToPath(new URL('../../', import.meta.url));

/**
 * Run a command in the repository, showing its output.
 *
 * @param {string} command
 * @param {string[]} args
 * @param {{ cwd?: string, env?: Record<string, string> }} [options]
 */
function run(command, args, { cwd = root, env = {} } = {}) {
  execFileSync(command, args, { cwd, env: { ...process.env, ...env }, stdio: 'inherit' });
}

/**
 * Build one Nuxt app fresh and return its static files. An old `.output` is removed first, so
 * a failed build can't leave the previous one to be packed.
 *
 * @param {string} app the app's folder under apps/
 * @param {string} pkg its workspace package
 * @param {Record<string, string>} settings the build settings it bakes in
 */
function buildFrontend(app, pkg, settings) {
  rmSync(join(root, 'apps', app, '.output'), { recursive: true, force: true });
  run('pnpm', ['--filter', pkg, 'build'], { env: settings });
  return join(root, 'apps', app, '.output/public');
}

/**
 * Build the admin, and the site when this release has one, with the same settings. The name
 * and logo are always set, empty when the build wasn't given them: Nuxt never replaces a set
 * variable from an app's own .env, so a developer's file can't add a name or a logo to a
 * release.
 *
 * @param {{ apiBase: string, siteName: string | null, siteLogo: string | null,
 *   deployWeb: boolean }} settings
 * @param {typeof buildFrontend} build
 * @returns {{ adminDir: string, webDir: string | null }} the built files
 */
export function buildFrontends({ apiBase, siteName, siteLogo, deployWeb }, build) {
  const given = {
    CHAPELCORE_API_BASE: apiBase,
    CHAPELCORE_SITE_NAME: siteName ?? '',
    CHAPELCORE_SITE_LOGO: siteLogo ?? '',
  };
  return {
    adminDir: build('admin/nuxt', '@chapelcore/admin', given),
    webDir: deployWeb ? build('web/nuxt', '@chapelcore/web', given) : null,
  };
}

/** @param {string[]} argv */
function main(argv) {
  const settings = parseSettings(argv, process.env);
  const dirty = dirtyPaths(root, ['apps', 'libs', 'version.json', 'scripts/deploy/server.sh']);
  if (dirty.length > 0) {
    throw new Error(
      `The working tree has changes that no commit holds; commit or stash them first:\n  ${dirty.join('\n  ')}`,
    );
  }
  let { releaseId } = settings;
  if (releaseId === null) {
    const commit = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
    })
      .trim()
      .slice(0, 12);
    releaseId = releaseIdFor(new Date(), commit);
    console.log(`RELEASE_ID is not set: using ${releaseId} for this local build.`);
  }

  const dist = join(root, 'dist/deploy');
  const stageDir = join(dist, 'stage');
  const releaseDir = join(dist, 'release');
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(stageDir, { recursive: true });
  const archivePath = join(dist, `${releaseId}.tar.gz`);
  try {
    console.log('Copying the tracked files of the API and its path packages…');
    const executables = copyTracked(root, trackedFiles(root, STAGED_PATHS), stageDir);

    console.log('Installing the API without dev packages…');
    const stageApi = join(stageDir, API);
    const composer = ['--no-interaction', '--no-progress'];
    run('composer', ['install', '--no-dev', '--optimize-autoloader', ...composer], {
      cwd: stageApi,
    });
    const vendorDir = join(stageApi, 'vendor');
    replacePathPackages(vendorDir);
    dropVendorBin(vendorDir);
    run(
      'composer',
      ['dump-autoload', '--no-dev', '--optimize', '--no-scripts', '--no-interaction'],
      {
        cwd: stageApi,
      },
    );

    console.log('Building the frontends…');
    run('pnpm', ['--filter', '@chapelcore/core', 'build']);
    const { adminDir, webDir } = buildFrontends(settings, buildFrontend);

    console.log('Assembling and packing the release…');
    assembleRelease({
      stageDir,
      adminDir,
      webDir,
      versionFile: join(root, 'version.json'),
      executables,
      out: releaseDir,
      releaseId,
      target: settings.target,
    });
    createArchive({ releaseDir, archivePath });
    const serverScript = join(dist, 'server.sh');
    copyFileSync(join(root, 'scripts/deploy/server.sh'), serverScript);
    writeChecksums([archivePath, serverScript], join(dist, 'checksums.sha256'));
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
    rmSync(releaseDir, { recursive: true, force: true });
  }

  console.log(`Built ${archivePath}\nSHA-256 ${sha256(archivePath)}`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`build-release: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
