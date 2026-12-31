<!--
  The repository's front page on GitHub: what ChapelCore is, where it stands, and where to read more.
  Why: it is the first thing a visitor or contributor sees.
  Connects to: libs/shared/brand/graphite/logo/ (the logo), CLAUDE.md (how we work), PLAN.md (roadmap),
  docs/runbooks/development.md (setup), CHANGELOG.md (what shipped).
-->

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="libs/shared/brand/graphite/logo/chapelcore-horizontal-dark.svg">
  <img src="libs/shared/brand/graphite/logo/chapelcore-horizontal-light.svg" alt="ChapelCore" width="280">
</picture>

**Steady software for small churches.**

ChapelCore is a modular church website and admin system, planned as open source. It is built first for Libby Church
of the Nazarene, where it will replace libbynaz.org, and is designed so any church can run it on
inexpensive shared hosting. It is being built as a statically generated public site and an admin
(Nuxt), and an API (Laravel on PHP) over a plain-PHP core.

## Status

Early development (0.1.0): Phase 1 (foundation: tooling, CI/CD, hosting) is done. The API and an admin
status page run in production; the new public site isn't built yet. Phase 2 (design system) is under way.
[PLAN.md](PLAN.md) has the roadmap and where each phase stands.

## Read more

- [CLAUDE.md](CLAUDE.md): how we work: workflow, coding standards, security rules and commands
- [PLAN.md](PLAN.md): roadmap, phases and decisions
- [docs/runbooks/development.md](docs/runbooks/development.md): setting up your machine
- [docs/design/DOMAIN-MODEL.md](docs/design/DOMAIN-MODEL.md): the data, in every language
- [CHANGELOG.md](CHANGELOG.md): what shipped
- [libs/shared/brand/](libs/shared/brand/): the ChapelCore logo, icons and colors

## License

Not chosen yet. The ChapelCore name and logos are reserved (see
[libs/shared/brand/](libs/shared/brand/README.md#rights)).
The fonts in `libs/shared/fonts/` are under the SIL Open Font License 1.1 (each folder's `OFL.txt`).
Libby's logos and icons aren't covered by any license of this repository
([NOTICE.md](libs/shared/theme/libby/logo/NOTICE.md)).
