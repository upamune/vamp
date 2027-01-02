const preview = document.querySelector(".preview")
const viewer = document.querySelector("#viewer")
const canvas = viewer.querySelector(".canvas")

if (typeof viewer.showModal === "function") {
  preview.setAttribute("aria-haspopup", "dialog")
  preview.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (!canvas.firstChild) canvas.append(preview.querySelector("img").cloneNode())
    viewer.showModal()
    canvas.scrollTo(Math.max(0, (canvas.scrollWidth - canvas.clientWidth) * 0.35), 0)
  })
  viewer.querySelector("button").addEventListener("click", () => viewer.close())
  viewer.addEventListener("click", event => {
    if (event.target === viewer) viewer.close()
  })
}
