import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  applyActionCode,
  checkActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
  type ActionCodeInfo,
  type ActionCodeSettings,
  type User,
} from 'firebase/auth';
import { auth, testFirestoreConnection } from '../firebase/config';
import {
  createFarmerProfile,
  getFarmerProfile,
  updateFarmerProfileDoc,
} from '../firebase/firestoreService';
import type { FarmerUserProfile } from '../types/fieldvision';

export type AuthErrorCode =
  | 'EMAIL_IN_USE'
  | 'INVALID_CREDENTIALS'
  | 'WEAK_PASSWORD'
  | 'INVALID_EMAIL'
  | 'PROVIDER_DISABLED'
  | 'UNAUTHORIZED_DOMAIN'
  | 'USER_DISABLED'
  | 'USER_NOT_FOUND'
  | 'EXPIRED_ACTION_CODE'
  | 'INVALID_ACTION_CODE'
  | 'INVALID_API_KEY'
  | 'PROFILE_SAVE_FAILED'
  | 'TOO_MANY_REQUESTS'
  | 'NETWORK_ERROR'
  | 'UNKNOWN';

export interface AuthActionResult {
  errorCode?: AuthErrorCode;
  rawCode?: string;
}

export interface RefreshProfileResult {
  ok: boolean;
  emailVerified: boolean;
  errorCode?: AuthErrorCode;
  rawCode?: string;
}

export interface VerifyResetCodeResult {
  ok: boolean;
  email?: string;
  errorCode?: AuthErrorCode;
  rawCode?: string;
}

export interface CheckActionCodeResult {
  ok: boolean;
  info?: ActionCodeInfo;
  errorCode?: AuthErrorCode;
  rawCode?: string;
}

export interface RegisterFarmerInput {
  fullName: string;
  email: string;
  mobileNumber: string;
  password: string;
  state: string;
  district: string;
  village: string;
  preferredLanguage: string;
}

interface AuthContextValue {
  user: User | null;
  emailVerified: boolean;
  profile: FarmerUserProfile | null;
  loading: boolean;
  firestoreConnected: boolean;
  register: (input: RegisterFarmerInput) => Promise<AuthActionResult>;
  login: (email: string, password: string) => Promise<AuthActionResult>;
  resetPassword: (email: string) => Promise<AuthActionResult>;
  validateResetCode: (oobCode: string) => Promise<VerifyResetCodeResult>;
  completePasswordReset: (oobCode: string, newPassword: string) => Promise<AuthActionResult>;
  inspectEmailActionCode: (oobCode: string) => Promise<CheckActionCodeResult>;
  consumeEmailActionCode: (oobCode: string) => Promise<AuthActionResult>;
  resendVerificationEmail: () => Promise<{ ok: boolean; errorCode?: AuthErrorCode; rawCode?: string }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<RefreshProfileResult>;
  saveCloudProfile: (
    updates: Partial<Omit<FarmerUserProfile, 'uid' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function buildEmailActionCodeSettings(): ActionCodeSettings | undefined {
  if (typeof window === 'undefined') return undefined;
  const { protocol, hostname, origin } = window.location;
  // Do not pass localhost as continueUrl because localhost is not in Firebase authorizedDomains
  if (
    protocol !== 'https:' ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.local')
  ) {
    return undefined;
  }
  return {
    url: `${origin}/auth/action`,
    handleCodeInApp: false,
  };
}

function mapFirebaseAuthError(error: unknown): { errorCode: AuthErrorCode; rawCode: string } {
  const rawCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  console.error('[FieldVision Auth Error]', rawCode || 'no-code');
  switch (rawCode) {
    case 'auth/email-already-in-use':
      return { errorCode: 'EMAIL_IN_USE', rawCode };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return { errorCode: 'INVALID_CREDENTIALS', rawCode };
    case 'auth/weak-password':
      return { errorCode: 'WEAK_PASSWORD', rawCode };
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return { errorCode: 'INVALID_EMAIL', rawCode };
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return { errorCode: 'PROVIDER_DISABLED', rawCode };
    case 'auth/unauthorized-domain':
    case 'auth/unauthorized-continue-uri':
      return { errorCode: 'UNAUTHORIZED_DOMAIN', rawCode };
    case 'auth/expired-action-code':
      return { errorCode: 'EXPIRED_ACTION_CODE', rawCode };
    case 'auth/invalid-action-code':
      return { errorCode: 'INVALID_ACTION_CODE', rawCode };
    case 'auth/user-disabled':
      return { errorCode: 'USER_DISABLED', rawCode };
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return { errorCode: 'INVALID_API_KEY', rawCode };
    case 'auth/too-many-requests':
      return { errorCode: 'TOO_MANY_REQUESTS', rawCode };
    case 'auth/network-request-failed':
      return { errorCode: 'NETWORK_ERROR', rawCode };
    default:
      return { errorCode: 'UNKNOWN', rawCode };
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profile, setProfile] = useState<FarmerUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [firestoreConnected, setFirestoreConnected] = useState(true);

  const loadUserProfile = useCallback(async (firebaseUser: User) => {
    try {
      const existing = await getFarmerProfile(firebaseUser.uid);
      if (existing) {
        setProfile(existing);
      } else {
        setProfile(null);
      }
    } catch {
      // Errors are logged inside handleFirestoreError; keep session alive safely
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void testFirestoreConnection().then((ok) => {
      if (active) setFirestoreConnected(ok);
    });

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      if (firebaseUser) {
        await loadUserProfile(firebaseUser);
      } else {
        setProfile(null);
      }
      if (active) setLoading(false);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [loadUserProfile]);

  const register = useCallback(
    async (input: RegisterFarmerInput): Promise<AuthActionResult> => {
      let cred;
      try {
        cred = await createUserWithEmailAndPassword(
          auth,
          input.email.trim(),
          input.password,
        );
      } catch (error) {
        return mapFirebaseAuthError(error);
      }

      try {
        await updateProfile(cred.user, { displayName: input.fullName.trim() });
      } catch {
        // Non-fatal
      }

      try {
        await createFarmerProfile(cred.user.uid, {
          fullName: input.fullName.trim(),
          email: input.email.trim(),
          mobileNumber: input.mobileNumber.trim(),
          state: input.state.trim(),
          district: input.district.trim(),
          village: input.village.trim(),
          preferredLanguage: input.preferredLanguage || 'en',
          landAreaAcres: null,
          mainCrops: [],
        });
      } catch {
        // Account created in Firebase Auth even if profile sync failed
        return { errorCode: 'PROFILE_SAVE_FAILED' };
      }

      try {
        const actionCodeSettings = buildEmailActionCodeSettings();
        if (actionCodeSettings) {
          await sendEmailVerification(cred.user, actionCodeSettings);
        } else {
          await sendEmailVerification(cred.user);
        }
      } catch {
        // Non-fatal if verification email cannot be dispatched immediately
      }

      setUser(cred.user);
      setEmailVerified(Boolean(cred.user.emailVerified));
      await loadUserProfile(cred.user);
      return {};
    },
    [loadUserProfile],
  );

  const login = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        setUser(cred.user);
        setEmailVerified(Boolean(cred.user.emailVerified));
        await loadUserProfile(cred.user);
        return {};
      } catch (error) {
        return mapFirebaseAuthError(error);
      }
    },
    [loadUserProfile],
  );

  const resetPassword = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      const cleanedEmail = email.trim();
      if (!cleanedEmail) {
        return { errorCode: 'INVALID_EMAIL', rawCode: 'auth/missing-email' };
      }
      try {
        const actionCodeSettings = buildEmailActionCodeSettings();
        if (actionCodeSettings) {
          try {
            await sendPasswordResetEmail(auth, cleanedEmail, actionCodeSettings);
          } catch (innerErr) {
            const innerCode =
              typeof innerErr === 'object' && innerErr !== null && 'code' in innerErr
                ? String((innerErr as { code?: unknown }).code)
                : '';
            if (
              innerCode === 'auth/unauthorized-continue-uri' ||
              innerCode === 'auth/invalid-continue-uri'
            ) {
              await sendPasswordResetEmail(auth, cleanedEmail);
            } else {
              throw innerErr;
            }
          }
        } else {
          await sendPasswordResetEmail(auth, cleanedEmail);
        }
        return {};
      } catch (error) {
        const mapped = mapFirebaseAuthError(error);
        if (mapped.rawCode === 'auth/user-not-found') {
          return { errorCode: 'USER_NOT_FOUND', rawCode: mapped.rawCode };
        }
        return mapped;
      }
    },
    [],
  );

  const validateResetCode = useCallback(
    async (oobCode: string): Promise<VerifyResetCodeResult> => {
      try {
        const accountEmail = await verifyPasswordResetCode(auth, oobCode);
        return { ok: true, email: accountEmail };
      } catch (error) {
        return { ok: false, ...mapFirebaseAuthError(error) };
      }
    },
    [],
  );

  const completePasswordReset = useCallback(
    async (oobCode: string, newPassword: string): Promise<AuthActionResult> => {
      try {
        await confirmPasswordReset(auth, oobCode, newPassword);
        return {};
      } catch (error) {
        return mapFirebaseAuthError(error);
      }
    },
    [],
  );

  const inspectEmailActionCode = useCallback(
    async (oobCode: string): Promise<CheckActionCodeResult> => {
      try {
        const info = await checkActionCode(auth, oobCode);
        return { ok: true, info };
      } catch (error) {
        return { ok: false, ...mapFirebaseAuthError(error) };
      }
    },
    [],
  );

  const consumeEmailActionCode = useCallback(
    async (oobCode: string): Promise<AuthActionResult> => {
      try {
        await applyActionCode(auth, oobCode);
        return {};
      } catch (error) {
        return mapFirebaseAuthError(error);
      }
    },
    [],
  );

  const resendVerificationEmail = useCallback(async (): Promise<{
    ok: boolean;
    errorCode?: AuthErrorCode;
    rawCode?: string;
  }> => {
    if (!auth.currentUser) return { ok: false, errorCode: 'UNKNOWN' };
    try {
      const actionCodeSettings = buildEmailActionCodeSettings();
      if (actionCodeSettings) {
        try {
          await sendEmailVerification(auth.currentUser, actionCodeSettings);
        } catch (innerErr) {
          const innerCode =
            typeof innerErr === 'object' && innerErr !== null && 'code' in innerErr
              ? String((innerErr as { code?: unknown }).code)
              : '';
          if (
            innerCode === 'auth/unauthorized-continue-uri' ||
            innerCode === 'auth/invalid-continue-uri'
          ) {
            await sendEmailVerification(auth.currentUser);
          } else {
            throw innerErr;
          }
        }
      } else {
        await sendEmailVerification(auth.currentUser);
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, ...mapFirebaseAuthError(error) };
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setUser(null);
    setEmailVerified(false);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async (): Promise<RefreshProfileResult> => {
    const current = auth.currentUser;
    if (!current) {
      setEmailVerified(false);
      return { ok: false, emailVerified: false, errorCode: 'UNKNOWN' };
    }
    try {
      await current.reload();
      const updated = auth.currentUser;
      const verified = Boolean(updated?.emailVerified);
      if (updated && verified) {
        // Refresh ID token claims so Firestore & UI immediately reflect email_verified: true
        await updated.getIdToken(true);
      }
      // Always keep the authentic Firebase User instance (never spread into a plain object)
      setUser(updated);
      setEmailVerified(verified);
      if (updated) {
        await loadUserProfile(updated);
      }
      return { ok: true, emailVerified: verified };
    } catch (error) {
      const mapped = mapFirebaseAuthError(error);
      return { ok: false, emailVerified: Boolean(auth.currentUser?.emailVerified), ...mapped };
    }
  }, [loadUserProfile]);

  const saveCloudProfile = useCallback(
    async (updates: Partial<Omit<FarmerUserProfile, 'uid' | 'createdAt' | 'updatedAt'>>) => {
      if (!auth.currentUser) return;
      const uid = auth.currentUser.uid;
      const existing = await getFarmerProfile(uid);
      if (!existing) {
        await createFarmerProfile(uid, {
          fullName: updates.fullName || auth.currentUser.displayName || 'Farmer',
          email: updates.email || auth.currentUser.email || '',
          mobileNumber: updates.mobileNumber || '',
          state: updates.state || '',
          district: updates.district || '',
          village: updates.village || '',
          preferredLanguage: updates.preferredLanguage || 'en',
          landAreaAcres: updates.landAreaAcres ?? null,
          mainCrops: updates.mainCrops ?? [],
        });
      } else {
        await updateFarmerProfileDoc(uid, updates);
      }
      await loadUserProfile(auth.currentUser);
    },
    [loadUserProfile],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        emailVerified,
        profile,
        loading,
        firestoreConnected,
        register,
        login,
        resetPassword,
        validateResetCode,
        completePasswordReset,
        inspectEmailActionCode,
        consumeEmailActionCode,
        resendVerificationEmail,
        logout,
        refreshProfile,
        saveCloudProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
