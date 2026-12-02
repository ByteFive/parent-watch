import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import api, { getApiErrorMessage } from "../services/api";
import { disconnectLocationSocket } from "../services/socket";

import type {
  LoginFormData,
  RegisterFormData,
} from "../lib/validations/authSchema";

import { toRegisterPayload } from "../lib/validations/authSchema";
import axios from "axios";

export type UserRole = "parent" | "child";

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  familyCode?: string;
}

interface AuthContextData {
  user: User | null;
  loading: boolean;
  authError: string | null;
  isAuthenticated: boolean;
  login: (data: LoginFormData) => Promise<User>;
  register: (data: RegisterFormData) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextData | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const checkAuth = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    try {
      const { data } = await api.get<{ user: User }>("/auth/me");

      setUser(data.user);

      return data.user;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        setUser(null);
        return null;
      }

      // Falha de rede/servidor não é prova de que a sessão expirou.
      setAuthError(getApiErrorMessage(error, "Não foi possível verificar sua sessão."));
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (formData: LoginFormData): Promise<User> => {
    setLoading(true);
    setAuthError(null);
    try {
      await api.post("/auth/login", {
        cpf: formData.cpf.replace(/\D/g, ""),
        password: formData.password,
      });
      const authenticatedUser = await checkAuth();
      if (!authenticatedUser) {
        throw new Error("O servidor não confirmou a sessão após o login.");
      }
      return authenticatedUser;
    } catch (error) {
      setUser(null);
      throw error;
    } finally {
      setLoading(false);
    }
  }, [checkAuth]);

  const register = useCallback(async (formData: RegisterFormData): Promise<void> => {
    try {
      await api.post("/auth/register", toRegisterPayload(formData));
    } catch (error) {
      throw new Error(
        getApiErrorMessage(error, "Não foi possível realizar o cadastro."),
        { cause: error },
      );
    }
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await api.post("/auth/logout");
    } finally {
      setUser(null);
      setAuthError(null);
      disconnectLocationSocket();
    }
  }, []);

  useEffect(() => {
    void checkAuth().catch((error) => {
      console.error("[AUTH] Falha ao recuperar sessão:", error);
    });
  }, [checkAuth]);

  const value = useMemo<AuthContextData>(() => ({
    user,
    loading,
    authError,
    isAuthenticated: Boolean(user),
    login,
    register,
    logout,
    checkAuth,
  }), [user, loading, authError, login, register, logout, checkAuth]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth deve ser utilizado dentro de AuthProvider."
    );
  }

  return context;
}
