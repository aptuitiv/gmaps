/* ===========================================================================
    Configuration file for Eleventy
    https://www.11ty.dev/docs/config/
=========================================================================== */

require('dotenv').config();

module.exports = function (eleventyConfig) {
    // Support the CSS files
    eleventyConfig.addPassthroughCopy("./site-src/css/");
    eleventyConfig.addWatchTarget("./site-src/css/");

    // Support the JS files
    eleventyConfig.addPassthroughCopy("./site-src/js/");
    eleventyConfig.addWatchTarget("./site-src/js/");

    // Don't let Eleventy read .gitignore. It ignores everything listed there, and that includes
    // the "dist" folder, which would stop it from watching dist/browser.js below. The output
    // folder and node_modules are still ignored without it.
    eleventyConfig.setUseGitIgnore(false);

    // Support the map JS file
    eleventyConfig.addWatchTarget("./dist/browser.js");
    eleventyConfig.addPassthroughCopy({ './dist/browser.js': 'map/browser.js' });

    eleventyConfig.setServerOptions({
        // Whether DOM diffing updates are applied where possible instead of page reloads
        // Disabling this because it caused weird issues with inline Javascript variables
        // and errors getting thrown because the variable already exists.
        domDiff: false,
        // Change the port so that this doesn't interfere with other local development
        port: 9090
    });

    // Add the Google Maps API key to the global data
    eleventyConfig.addGlobalData('apiKey', process.env.GOOGLE_MAPS_API_KEY);

    // Return your Object options:
    return {
        dir: {
            input: "site-src",
            output: "site-dist"
        }
    }
};
