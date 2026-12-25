const SCOPES = ['Files.Read'];

export async function initAuth(config) {
  const pca = new msal.PublicClientApplication({
    auth: {
      clientId: config.clientId,
      authority: config.authority,
      redirectUri: config.redirectUri,
    },
    cache: { cacheLocation: 'localStorage' },
  });
  await pca.initialize();

  const redirect = await pca.handleRedirectPromise();
  if (redirect?.account) pca.setActiveAccount(redirect.account);

  return {
    async getToken() {
      const account = pca.getActiveAccount() ?? pca.getAllAccounts()[0];
      if (!account) throw Object.assign(new Error('Nicht angemeldet'), { status: 401 });
      try {
        const result = await pca.acquireTokenSilent({ scopes: SCOPES, account });
        return result.accessToken;
      } catch {
        throw Object.assign(new Error('Erneute Anmeldung nötig'), { status: 401 });
      }

    },
    signIn() {
      return pca.loginRedirect({ scopes: SCOPES });
    },
  };
}
