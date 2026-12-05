"use strict";
(() => {
  const productionUrl = "https://allinthepast.github.io/Hatton-Family-Site/";
  const requestForm = $("requestReset");
  const changeForm = $("changePassword");
  let clientPromise;
  function authClient() {
    if (!clientPromise) clientPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js";
      script.integrity = "sha384-rwykjmWNwVxboyFmvK9OXN0wj9hnMHA2aAHtits54DuACyCq0M2PrSNxhRb+hvXT";
      script.crossOrigin = "anonymous";
      script.onerror = () => { clientPromise = null; reject(new Error("Load failed")); };
      script.onload = () => {
        const {auth} = window.supabase.createClient(base, key, { auth: {
          flowType: "implicit", persistSession: false, autoRefreshToken: false,
          storageKey: "hatton-password-recovery"
        }});
        auth.onAuthStateChange((event, session) => {
          if (event === "PASSWORD_RECOVERY" && session) {
            show(changeForm);
            $("newPassword").focus();
            status("");
          }
        });
        resolve(auth);
      };
      document.head.append(script);
    });
    return clientPromise;
  }
  function show(form) {
    for (const panel of [$("login"), requestForm, changeForm]) panel.hidden = panel !== form;
  }
  function showRequest(message = "") {
    show(requestForm);
    $("recoveryEmail").focus();
    status(message);
  }
  $("forgot").onclick = event => {
    event.preventDefault();
    $("recoveryEmail").value = $("email").value;
    showRequest();
  };
  requestForm.onsubmit = async event => {
    event.preventDefault();
    const button = requestForm.querySelector("button");
    button.disabled = true;
    status("Requesting a recovery email…");
    try {
      const auth = await authClient();
      const {error} = await auth.resetPasswordForEmail($("recoveryEmail").value.trim(), {redirectTo: productionUrl});
      if (error && (error.status >= 500 || error.status === 429 || !error.status)) throw error;
      status("If your address is eligible, check your inbox and spam folder for the recovery link.");
    } catch { status("The email request could not be completed. Please try again in a few minutes."); }
    finally { button.disabled = false; }
  };
  const confirmField = $("confirmPassword");
  for (const field of [$("newPassword"), confirmField]) field.oninput = () => confirmField.setCustomValidity("");
  changeForm.onsubmit = async event => {
    event.preventDefault();
    if ($("newPassword").value !== confirmField.value) {
      confirmField.setCustomValidity("The passwords must match.");
      confirmField.reportValidity();
      return;
    }
    const button = changeForm.querySelector("button");
    button.disabled = true;
    try {
      const auth = await authClient();
      const {error} = await auth.updateUser({password: confirmField.value});
      if (error) throw error;
      changeForm.reset();
      show($("login"));
      $("email").focus();
      status("Password saved. Sign in with your new password.");
      await auth.signOut({scope: "local"}).catch(() => {});
    } catch { status("Could not save the password. Try a different password or request a fresh recovery link from sign-in."); }
    finally { button.disabled = false; }
  };
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (fragment.has("error") || fragment.has("access_token") || fragment.get("type") === "recovery") {
    const invalid = () => {
      history.replaceState(null, "", location.pathname);
      showRequest("This recovery link is invalid or expired. Request a new email.");
    };
    if (fragment.get("type") !== "recovery" || !fragment.get("access_token") || !fragment.get("refresh_token")) {
      invalid();
    } else {
      show(null);
      status("Checking your recovery link…");
      authClient().then(async auth => {
        const {data, error} = await auth.getSession();
        if (error || !data.session) invalid();
      }).catch(invalid);
    }
  } else if (location.hash === "#recover") showRequest();
})();
