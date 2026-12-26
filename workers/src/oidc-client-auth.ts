// RFC 6749 section 2.3.1 requires each credential to be form-encoded
// separately before joining them with ':' and applying HTTP Basic encoding.
function formEncodeCredential(value: string): string {
  return new URLSearchParams({ v: value }).toString().slice(2);
}

export function createVoidIdTokenRequest(
  clientId: string,
  clientSecret: string,
  code: string,
  redirectUri: string,
  verifier: string,
): RequestInit {
  const credentials = `${formEncodeCredential(clientId)}:${formEncodeCredential(clientSecret)}`;
  return {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${btoa(credentials)}`,
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }),
  };
}
