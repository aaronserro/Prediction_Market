/** Emailed links carry the token in the fragment so it never reaches server logs. */
export function linkToken(hash) {
	return new URLSearchParams(hash.replace(/^#/, '')).get('token') || ''
}
