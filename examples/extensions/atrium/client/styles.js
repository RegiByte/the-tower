import { toastsCss } from '/lib/chrome.js'
import { componentsLayer, rendererLayer } from '/lib/view.js'

/**
 * This page's look, in the cascade layers where the tower's views and the themes can draw over it: a stylesheet linked
 * from index.html would outweigh both.
 */
export const addStyles = async () => {
  const [base, page] = await Promise.all(['base.css', 'atrium.css'].map(async (file) => (await fetch(file)).text()))
  const style = document.createElement('style')
  style.textContent = componentsLayer(base + toastsCss) + rendererLayer(page)
  document.head.append(style)
}
