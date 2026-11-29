import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  getIdTokenResult
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, firebaseConfigured } from '../config/firebase';

type UserData = {
  email: string | null;
  createdAt?: unknown;
  subscription?: {
    status?: string;
    planId?: string;
    subscriptionEndDate?: unknown;
  };
};

interface AuthContextType {
  user: User | null;
  userData: UserData | null;
  loading: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  signupWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshUserData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const googleProvider = new GoogleAuthProvider();

  const refreshUserData = async () => {
    if (!firebaseConfigured || !auth || !db) {
      setUserData(null);
      return;
    }
    if (!auth.currentUser) {
      setUserData(null);
      return;
    }
    const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
    setUserData(userDoc.exists() ? userDoc.data() as UserData : null);
  };

  const ensureUserDocument = async (currentUser: User) => {
    if (!firebaseConfigured || !auth || !db) return;
    const userRef = doc(db, 'users', currentUser.uid);
    const userDoc = await getDoc(userRef);
    if (!userDoc.exists()) {
      await setDoc(userRef, { email: currentUser.email, createdAt: serverTimestamp() });
    }
    await refreshUserData();
    const token = await getIdTokenResult(currentUser);
    setIsAdmin(token.claims.admin === true);
  };

  const signup = async (email: string, password: string) => {
    if (!auth) throw new Error('Firebase is not configured');
    await createUserWithEmailAndPassword(auth, email, password);
  };

  const signupWithGoogle = async () => {
    if (!auth) throw new Error('Firebase is not configured');
    await signInWithPopup(auth, googleProvider);
  };
  const login = async (email: string, password: string) => {
    if (!auth) throw new Error('Firebase is not configured');
    await signInWithEmailAndPassword(auth, email, password);
  };
  const loginWithGoogle = async () => {
    if (!auth) throw new Error('Firebase is not configured');
    await signInWithPopup(auth, googleProvider);
  };
  const logout = async () => {
    if (auth) await signOut(auth);
    setUserData(null);
    setIsAdmin(false);
  };

  useEffect(() => {
    if (!firebaseConfigured || !auth) {
      setLoading(false);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, async currentUser => {
      setUser(currentUser);
      try {
        if (currentUser) await ensureUserDocument(currentUser);
        else { setUserData(null); setIsAdmin(false); }
      } catch (error) {
        console.error('Error loading authenticated user:', error);
        setUserData(null);
      } finally { setLoading(false); }
    });
    return unsubscribe;
  }, []);

  return (
    <AuthContext.Provider value={{
      user, userData, loading, isAdmin, login, signup, loginWithGoogle,
      signupWithGoogle, logout, refreshUserData
    }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
