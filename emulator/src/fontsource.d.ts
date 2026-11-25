// @fontsource packages export each weight as "<family>/<weight>", mapped to a CSS
// file by their package.json "exports". Vite resolves them; TypeScript needs to
// know they exist.
declare module '@fontsource/*';
