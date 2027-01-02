// The browser owns the credential. Blood issues challenges and verifies each response.
const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
const decode = value => Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0))

async function send(fields) {
  const response = await fetch("/passkeys", {
    method: "POST", mode: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Vamp-UI": "1" },
    body: JSON.stringify(fields)
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || "Please try again.")
  return result
}

async function authenticate(register) {
  const buttons = document.querySelectorAll("button")
  const message = document.querySelector("#result")
  const input = document.querySelector("#code")
  message.textContent = ""
  buttons.forEach(b => { b.disabled = true })
  try {
    if (!window.PublicKeyCredential || !window.isSecureContext || /^\d+\.\d+\.\d+\.\d+$/.test(location.hostname)) {
      throw new Error("Use localhost or the configured HTTPS hostname in a passkey-capable browser.")
    }
    const code = register && input ? input.value.trim() : ""
    const { challenge, handle } = await send({ action: register ? "register" : "login", code })
    const publicKey = { challenge: decode(challenge), timeout: 120000 }
    const credential = register
      ? await navigator.credentials.create({ publicKey: {
          ...publicKey, rp: { name: "vamp" }, attestation: "none",
          user: { id: decode(handle), name: "admin-" + handle.slice(0, 6), displayName: "vamp admin" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" }
        } })
      : await navigator.credentials.get({ publicKey: { ...publicKey, userVerification: "required" } })
    const r = credential.response
    await send({
      action: "finish", challenge, code, id: encode(credential.rawId),
      client: encode(r.clientDataJSON),
      data: encode(register ? r.getAuthenticatorData() : r.authenticatorData),
      ...(register ? {} : { signature: encode(r.signature), handle: encode(r.userHandle) })
    })
    if (!register) return location.replace("/")
    if (input) {
      input.value = ""
      input.closest("details").open = false
    }
    message.textContent = input ? "Passkey registered. Sign in to continue." : "Passkey added."
  } catch (error) {
    message.textContent = error.name === "NotAllowedError" ? "Passkey request cancelled or unavailable." : error.message
  } finally {
    buttons.forEach(b => { b.disabled = false })
  }
}

document.querySelector("#signin")?.addEventListener("click", () => authenticate(false))
document.querySelector("#add").addEventListener("click", () => authenticate(true))
