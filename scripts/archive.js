const fs = require("fs");
const { execSync } = require("child_process");
const path = require("path");

// Usage: node archive.js [mode]
const mode = process.argv[2] || "production";

function createArchive() {
  let originalManifestBackup = null;

  try {
    const pkg = JSON.parse(fs.readFileSync("./package.json", "utf8"));
    const manifestFile = "manifest.chrome.json";

    if (!fs.existsSync(manifestFile)) {
      throw new Error(`Manifest file not found: ${manifestFile}`);
    }

    // Save the original manifest.json if it exists
    if (fs.existsSync("manifest.json")) {
      originalManifestBackup = fs.readFileSync("manifest.json", "utf8");
      console.log(`💾 Backed up existing manifest.json`);
    }

    // Copy the Chrome manifest to manifest.json
    fs.copyFileSync(manifestFile, "manifest.json");
    console.log(`📋 Using ${manifestFile} as manifest.json`);

    const manifest = JSON.parse(fs.readFileSync("./manifest.json", "utf8"));
    const name = pkg.name;
    const version = manifest.version;

    // Create structure: releases/version/
    const versionDir = path.join("./releases", version);

    // Create a version directory if it doesn't exist
    if (!fs.existsSync(versionDir)) {
      fs.mkdirSync(versionDir, { recursive: true });
      console.log(`📁 Created version directory: ${versionDir}`);
    }

    const outputName = `${name}-chrome-${mode}.zip`;
    const outputPath = path.join(versionDir, outputName);

    const excludePatterns = ["*.DS_Store", ".claude", ".claude/*", "CLAUDE.md"];
    const excludeArgs = excludePatterns.map(p => `-x "${p}"`).join(" ");
    const filesToInclude = "manifest.json _locales assets/icons extension/dist popup/dist";

    if (fs.existsSync(outputPath)) {
      fs.unlinkSync(outputPath);
    }

    const command = `zip -vr ${outputPath} ${filesToInclude} ${excludeArgs}`;
    console.log(`📦 Creating chrome package...`);

    console.log(`Running: ${command}`);
    execSync(command, { stdio: "inherit" });

    console.log(`✅ Successfully packaged as ${path.relative('.', outputPath)}`);

    const stats = fs.statSync(outputPath);
    const fileSizeInMB = (stats.size / (1024 * 1024)).toFixed(2);
    console.log(`📊 Package size: ${fileSizeInMB} MB`);

    // Restore original manifest.json and clean up temporary manifest.json
    if (originalManifestBackup) {
      fs.writeFileSync("manifest.json", originalManifestBackup);
      console.log(`🔄 Restored original manifest.json`);
    } else {
      fs.unlinkSync("manifest.json");
      console.log(`🧹 Cleaned up temporary manifest.json`);
    }

    return outputPath;

  } catch (error) {
    console.error("❌ Error creating archive:", error.message);

    // Restore original manifest.json even if an error occurs
    if (originalManifestBackup) {
      try {
        fs.writeFileSync("manifest.json", originalManifestBackup);
        console.log(`🔄 Restored original manifest.json after error`);
      } catch (restoreError) {
        console.warn(`⚠️ Could not restore original manifest.json: ${restoreError.message}`);
      }
    } else if (fs.existsSync("manifest.json")) {
      try {
        fs.unlinkSync("manifest.json");
        console.log(`🧹 Cleaned up temporary manifest.json after error`);
      } catch (cleanupError) {
        console.warn(`⚠️ Could not clean up manifest.json: ${cleanupError.message}`);
      }
    }

    process.exit(1);
  }
}

console.log(`📦 Creating chrome package...`);
const outputPath = createArchive();
console.log(`📁 File created: ${path.relative('.', outputPath)}`);
