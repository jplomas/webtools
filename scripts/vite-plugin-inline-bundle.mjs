// Inlines the built JS and CSS into index.html so the release is one file.
//
// Replaces vite-plugin-singlefile, whose only non-trivial dependency
// (micromatch -> braces) carries an unpatched high-severity advisory
// (GHSA-vfj7-8cjw-p6xm) and was only used for an `inlinePattern` option this
// project never set. Behaviour matches vite-plugin-singlefile 2.3.3 with
// default options, for Vite 8 (Rolldown).

const isJsFile = /\.[mc]?js$/
const isCssFile = /\.css$/
const isHtmlFile = /\.html?$/

export function replaceScript(html, scriptFilename, scriptCode) {
  const f = scriptFilename.replaceAll('.', '\\.')
  const reScript = new RegExp(`<script([^>]*?) src="(?:[^"]*?/)?${f}"([^>]*)></script>`)
  // Escape anything that could close the script element early.
  // Vite 8.4 appends a 32-character hash to its preload marker.
  const code = scriptCode.replace(/"?__VITE_PRELOAD__(?:[\da-f]{32})?"?/g, 'void 0').replace(/<(\/script>|!--)/g, '\\x3C$1')
  return html.replace(reScript, (_, beforeSrc, afterSrc) => `<script${beforeSrc}${afterSrc}>${code.trim()}</script>`)
}

export function replaceCss(html, cssFilename, cssCode) {
  const f = cssFilename.replaceAll('.', '\\.')
  const reStyle = new RegExp(`<link([^>]*?) href="(?:[^"]*?/)?${f}"([^>]*)>`)
  const code = cssCode.replace('@charset "UTF-8";', '')
  return html.replace(reStyle, (_, beforeSrc, afterSrc) => `<style${beforeSrc}${afterSrc}>${code.trim()}</style>`)
}

export function inlineBundle() {
  return {
    name: 'inline-bundle',
    enforce: 'post',
    config(config) {
      config.build ??= {}
      config.build.assetsInlineLimit = () => true
      config.build.chunkSizeWarningLimit = 100000000
      config.build.cssCodeSplit = false
      // Relative URLs, with output in the dist root rather than dist/assets.
      config.base = './'
      config.build.assetsDir = ''
      config.build.rollupOptions ??= {}
      config.build.rollupOptions.output ??= {}
      const outputs = [config.build.rollupOptions.output].flat()
      for (const out of outputs) out.codeSplitting = false
    },
    generateBundle(_options, bundle) {
      const names = Object.keys(bundle)
      const js = names.filter((n) => isJsFile.test(n))
      const css = names.filter((n) => isCssFile.test(n))
      const inlined = []
      for (const name of names.filter((n) => isHtmlFile.test(n))) {
        const page = bundle[name]
        let html = page.source
        for (const file of js) {
          if (bundle[file].code == null) continue
          inlined.push(file)
          html = replaceScript(html, bundle[file].fileName, bundle[file].code)
        }
        for (const file of css) {
          inlined.push(file)
          html = replaceCss(html, bundle[file].fileName, bundle[file].source)
        }
        page.source = html
      }
      for (const file of inlined) delete bundle[file]
    },
  }
}
