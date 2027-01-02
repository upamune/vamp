// The browser owns the credential. Blood issues challenges and verifies each response.
const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
const decode = value => Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0))

async function send(fields, signal) {
  const response = await fetch("/admin/passkeys", {
    method: "POST", mode: "same-origin", cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    headers: { "Content-Type": "application/json", "X-Vamp-UI": "1" },
    body: JSON.stringify(fields)
  })
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("Reload the page and sign in again.")
  }
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || "Please try again.")
  return result
}

const signIn = document.querySelector("#signin")
const add = document.querySelector("#add")
const cancel = document.querySelector("#cancel")
const message = document.querySelector("#result")
const input = document.querySelector("#code")
const enroll = document.querySelector("#enroll")
let active

async function authenticate(register) {
  if (active) return
  active = new AbortController()
  const signal = active.signal
  if (signIn) signIn.disabled = true
  add.disabled = register
  if (input) input.readOnly = register
  if (cancel) cancel.hidden = false
  message.textContent = register ? "Checking enrollment…" : "Starting sign-in…"
  try {
    if (!window.PublicKeyCredential || !window.isSecureContext || /^\d+\.\d+\.\d+\.\d+$/.test(location.hostname)) {
      throw new Error("Use localhost or the configured HTTPS hostname in a passkey-capable browser.")
    }
    const code = register && input ? input.value.trim() : ""
    const { challenge, handle } = await send({ action: register ? "register" : "login", code }, signal)
    message.textContent = register ? "Confirm the new passkey on your device." : "Choose a passkey on your device."
    const publicKey = { challenge: decode(challenge), timeout: 90000 }
    const credential = register
      ? await navigator.credentials.create({ signal, publicKey: {
          ...publicKey, rp: { name: "vamp" }, attestation: "none",
          user: { id: decode(handle), name: "admin-" + handle.slice(0, 6), displayName: "vamp admin" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" }
        } })
      : await navigator.credentials.get({ signal, publicKey: { ...publicKey, userVerification: "required" } })
    signal.throwIfAborted()
    message.textContent = "Verifying passkey…"
    const r = credential.response
    await send({
      action: "finish", challenge, code, id: encode(credential.rawId),
      client: encode(r.clientDataJSON),
      data: encode(register ? r.getAuthenticatorData() : r.authenticatorData),
      ...(register ? {} : { signature: encode(r.signature), handle: encode(r.userHandle) })
    }, signal)
    if (!register) return location.replace(location.pathname === "/admin/device" ? "/admin/device" + location.search : "/admin/")
    if (input) {
      input.value = ""
      input.closest("details").open = false
    }
    message.textContent = input ? "Passkey registered. Sign in to continue." : "Passkey added."
  } catch (error) {
    if (signal.aborted) message.textContent = ""
    else if (error.name === "TimeoutError") message.textContent = "Gateway timed out. Try again."
    else if (error.name === "NotAllowedError") message.textContent = "Passkey request cancelled or unavailable."
    else message.textContent = error.message
  } finally {
    active = undefined
    if (signIn) signIn.disabled = false
    add.disabled = false
    if (input) input.readOnly = false
    if (cancel) cancel.hidden = true
  }
}

cancel?.addEventListener("click", () => active?.abort())
signIn?.addEventListener("click", () => {
  if (input) input.closest("details").open = false
  authenticate(false)
})
if (enroll) {
  const details = enroll.closest("details")
  details.addEventListener("toggle", () => {
    if (details.open && !add.disabled) active?.abort()
    if (details.open) input.focus()
  })
  enroll.addEventListener("submit", event => {
    event.preventDefault()
    authenticate(true)
  })
} else {
  add.addEventListener("click", () => authenticate(true))
}
