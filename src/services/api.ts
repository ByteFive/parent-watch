import axios from "axios";

// As rotas Express são servidas diretamente em /auth, /family e /locations.
const api = axios.create({
  baseURL: (import.meta.env.VITE_API_URL || "http://localhost:8080").replace(/\/$/, ""),
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
  // Render pode precisar inicializar uma instância gratuita após período ocioso.
  timeout: 60000,
});

export function getApiErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || error.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

export default api;
