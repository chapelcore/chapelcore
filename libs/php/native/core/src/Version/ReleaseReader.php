<?php

/**
 * ReleaseReader.php — reads the RELEASE file into a release id.
 *
 * Why: a deploy tells the release it just switched to from the one it replaces by the id
 * /health reports (DOMAIN-MODEL §4). No file means the API runs from a working copy, which
 * is normal, so that is null. A file with something that isn't a ReleaseId stops with a
 * message naming the file, so a wrong id is never shown.
 *
 * How it connects: Laravel's AppServiceProvider reads the RELEASE file next to version.json and
 * passes the result to HealthService; the deploy build writes the file.
 */

declare(strict_types=1);

namespace ChapelCore\Core\Version;

use ChapelCore\Core\Model\Notation;
use InvalidArgumentException;
use RuntimeException;

final readonly class ReleaseReader
{
    /** A release id is at most 64 characters, so a file this large is not one (and is never read whole). */
    private const int MAX_BYTES = 256;

    public function __construct(private string $path) {}

    /**
     * @return string|null the release id, or null when the file is missing or holds only whitespace
     * @throws RuntimeException when the file cannot be read, is larger than 256 bytes or holds something that isn't a ReleaseId
     */
    public function read(): ?string
    {
        if (!file_exists($this->path)) {
            return null;
        }

        $text = is_file($this->path) && is_readable($this->path) ? file_get_contents($this->path, false, null, 0, self::MAX_BYTES + 1) : false;
        if ($text === false) {
            throw new RuntimeException("{$this->path} cannot be read");
        }
        if (strlen($text) > self::MAX_BYTES) {
            throw new RuntimeException("{$this->path} is too large to hold a release id");
        }

        $id = trim($text);
        if ($id === '') {
            return null;
        }

        try {
            return Notation::releaseId($id, 'release');
        } catch (InvalidArgumentException $e) {
            throw new RuntimeException("{$this->path} must hold a release id such as \"20261210T181500Z-a32ece2f1c3b\"", 0, $e);
        }
    }
}
