export type GoogleCallbackStage = 'attempt'|'authorization_response'|'token_exchange'|'id_token_verification'|'pending_create';

// Never return exception messages, stacks, URLs, claims or browser data here.
// Both fields are fixed enums so upstream/provider errors cannot leak secrets.
export function googleCallbackDiagnostic(stage:GoogleCallbackStage,error:unknown) {
 let reason:'rejected'|'timeout'|'jwks_response_invalid'|'identity_invalid'='rejected';
 if(error&&typeof error==='object'){
  const code='code' in error?error.code:undefined;
  if(code==='ERR_JWKS_TIMEOUT'||('name' in error&&error.name==='TimeoutError'))reason='timeout';
  else if(code==='ERR_JOSE_GENERIC')reason='jwks_response_invalid';
  else if(typeof code==='string'&&['ERR_JWS_SIGNATURE_VERIFICATION_FAILED','ERR_JWT_CLAIM_VALIDATION_FAILED','ERR_JWT_EXPIRED'].includes(code))reason='identity_invalid';
 }
 return {event:'auth.google.callback_failed' as const,stage,reason};
}
