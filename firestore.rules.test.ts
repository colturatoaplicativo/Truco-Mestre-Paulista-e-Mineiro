/**
 * Verificação de segurança para os 12 vetores Dirty Dozen contra firestore.rules.
 * Pode ser executado com @firebase/rules-unit-testing em emulador local.
 */
export const dirtyDozenCases = [
  { name: 'Identity Spoofing on Public Profile Create', collection: 'users/attacker', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified Email Write', collection: 'users/unverified', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow Field Injection', collection: 'users/attacker', expected: 'PERMISSION_DENIED' },
  { name: 'PII Cross-User Read', collection: 'users/victim/private/state', expected: 'PERMISSION_DENIED' },
  { name: 'Blanket Collection Listing', collection: 'users', expected: 'PERMISSION_DENIED' },
  { name: 'Client-Forged Timestamp', collection: 'users/attacker', expected: 'PERMISSION_DENIED' },
  { name: 'Immutable Field Mutation', collection: 'users/attacker', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized Nickname', collection: 'users/attacker', expected: 'PERMISSION_DENIED' },
  { name: 'Path ID Poisoning', collection: 'users/bad$id', expected: 'PERMISSION_DENIED' },
  { name: 'Array Overflow Exhaustion', collection: 'users/attacker/private/state', expected: 'PERMISSION_DENIED' },
  { name: 'Type Poisoning', collection: 'users/attacker', expected: 'PERMISSION_DENIED' },
  { name: 'Arbitrary Private Subcollection Doc', collection: 'users/attacker/private/evilDoc', expected: 'PERMISSION_DENIED' }
];
