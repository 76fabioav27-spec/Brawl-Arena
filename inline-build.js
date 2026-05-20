import fs from 'fs';
import path from 'path';

const distPath = path.join(process.cwd(), 'dist');
console.log('Starting standalone HTML inlining process...');

try {
  // 1. Read the production template HTML
  let html = fs.readFileSync(path.join(distPath, 'index.html'), 'utf8');

  // 2. Identify built JS and CSS asset files
  const assetsDir = path.join(distPath, 'assets');
  if (!fs.existsSync(assetsDir)) {
    console.error('Error: dist/assets folder does not exist!');
    process.exit(1);
  }

  const files = fs.readdirSync(assetsDir);
  const jsFile = files.find(f => f.endsWith('.js'));
  const cssFile = files.find(f => f.endsWith('.css'));

  if (!jsFile || !cssFile) {
    console.error('Error: Could not find JS or CSS built assets!');
    process.exit(1);
  }

  console.log(`Found built JS: ${jsFile}`);
  console.log(`Found built CSS: ${cssFile}`);

  const jsContent = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8');
  const cssContent = fs.readFileSync(path.join(assetsDir, cssFile), 'utf8');

  // 3. Inline the JS file inside a <script type="module"></script> tag
  // Replace: <script type="module" crossorigin src="/assets/index-XXXX.js"></script>
  // Ensure we cover any variations of script patterns produced by Vite
  const scriptRegex = /<script\b[^>]*src="[^"]*\/assets\/[^"]+\.js"[^>]*><\/script>/gi;
  html = html.replace(scriptRegex, () => {
    return `<script type="module">\n${jsContent}\n</script>`;
  });

  // 4. Inline the CSS file inside a <style></style> tag
  // Replace: <link rel="stylesheet" crossorigin href="/assets/index-XXXX.css">
  const styleRegex = /<link\b[^>]*href="[^"]*\/assets\/[^"]+\.css"[^>]*>/gi;
  html = html.replace(styleRegex, () => {
    return `<style>\n${cssContent}\n</style>`;
  });

  // 5. Write out the fully unified standalone HTML to dist/index.html for deployment
  fs.writeFileSync(path.join(distPath, 'index.html'), html, 'utf8');
  console.log('Saved single-file inlined app to: dist/index.html');

  // 6. Also overwrite brawl-stars-standalone.html in the root so it matches perfectly
  fs.writeFileSync(path.resolve(process.cwd(), 'brawl-stars-standalone.html'), html, 'utf8');
  console.log('Saved single-file inlined app to: brawl-stars-standalone.html');

  // 7. Output a .json version containing the standalone HTML content
  const jsonContent = JSON.stringify({
    description: "Brawl Arena Standalone Application File",
    filename: "brawl-stars-standalone.html",
    html: html
  }, null, 2);
  fs.writeFileSync(path.resolve(process.cwd(), 'brawl-stars-standalone.json'), jsonContent, 'utf8');
  console.log('Saved single-file inlined JSON version to: brawl-stars-standalone.json');

  console.log('Standalone HTML packaging completed successfully!');
} catch (error) {
  console.error('Error during inlining process:', error);
  process.exit(1);
}
