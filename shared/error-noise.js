// Errors raised by code the browser or an extension injects into the page, not by
// the game: Firefox for iOS (__firefox__), the Dark Reader extension, Chrome for
// iOS (__gCrWeb) and similar in-app browser bridges. The client does not send these
// and the relay Worker drops them, so the report list shows only the game's faults.
const INJECTED=/__firefox__|\bDarkReader\b|__gCrWeb|webkit\.messageHandlers|instantSearchSDKJSBridge|ucbrowser|_AutofillCallbackHandler/i;

/** Whether a report's message or stack names a browser- or extension-injected script. */
export function injectedScriptError(message='',stack=''){return INJECTED.test(String(message))||INJECTED.test(String(stack));}
