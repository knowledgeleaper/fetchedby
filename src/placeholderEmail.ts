// Accounts made by an agent, a wallet, a card or a trial start with a made-up address and an unknown random password
export const isPlaceholderEmail = (email: string) => email.endsWith('@agentpulse.local') || email.endsWith('@local');
