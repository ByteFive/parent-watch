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

  // Recupera a sessão através do cookie HttpOnly.
  const checkAuth = useCallback(async (): Promise<User | null> => {
    try {
      const { data } = await api.get<{ user: User }>("/auth/me");

      setUser(data.user);

      return data.user;
    } catch (error) {
     if (axios.isAxiosError(error) && error.response?.status === 401) {
        setUser(null);
        return null;
      }
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  // Login: backend cria o cookie e /auth/me confirma a sessão.
  const login = useCallback(
    async (formData: LoginFormData): Promise<User> => {
      setLoading(true);

      try {
        await api.post("/auth/login", {
          cpf: formData.cpf.replace(/\D/g, ""),
          password: formData.password,
        });

        const authenticatedUser = await checkAuth();

        if (!authenticatedUser) {
          throw new Error("Não foi possível estabelecer a sessão.");
        }

        return authenticatedUser;
      } catch (error) {
        setUser(null);
        throw error;
      } finally {
        setLoading(false);
      }
    },
    [checkAuth]
  );

  // Cadastro.
  const register = useCallback(
    async (formData: RegisterFormData): Promise<void> => {
      try {
        const payload = toRegisterPayload(formData);

        await api.post("/auth/register", payload);
      } catch (error) {
        throw new Error(
          getApiErrorMessage(error, "Não foi possível realizar o cadastro."),
          { cause: error }
        );
      }
    },
    []
  );

  // Logout.
  const logout = useCallback(async (): Promise<void> => {
    try {
      await api.post("/auth/logout");
    } finally {
      setUser(null);
      disconnectLocationSocket();
    }
  }, []);

  // Verifica a sessão ao iniciar a aplicação.
  useEffect(() => {
    void checkAuth().catch((error) => {
      console.error("[AUTH] Falha ao recuperar sessão:", error);
    });
  }, [checkAuth]);

  const value = useMemo<AuthContextData>(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      checkAuth,
    }),
    [user, loading, login, register, logout, checkAuth]
  );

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
