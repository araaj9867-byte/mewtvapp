import * as SecureStore from 'expo-secure-store';

/** Sign-in tokens live in the phone's keychain / keystore, never in plain storage. */
export const secure = {
  get: (key: string) => {
    try {
      return SecureStore.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => SecureStore.setItem(key, value),
  remove: (key: string) => SecureStore.deleteItemAsync(key),
};
