# Contributing

**Found a bug?** [Open an issue](https://github.com/Veditsharma/vanish/issues) with the site, your browser and version, what you did, and what you saw. Please don't attach footage of other people.

**Want to change something?**
1. Fork the repo and create a branch.
2. Run `npm install`, make your change in `src/`, then `npm test`.
3. Open a pull request that says what changed and why.

To support another site, add its address to both `host_permissions` and `content_scripts` in `manifest.json`, and say in the pull request how you tested it.

Two rules for every change: nothing from the camera leaves the device, and a failure must show the cover, never the raw camera.
