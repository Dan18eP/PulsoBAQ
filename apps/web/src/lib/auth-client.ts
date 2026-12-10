import { createAuthClient } from "better-auth/react";

export type AppRole = "gestor_riesgo" | "funcionario_campo" | "colaborador_vigia" | "familia";

export const authClient = createAuthClient({
  baseURL:
    typeof window !== "undefined" ? window.location.origin : "http://localhost:5173",
});

export const { useSession, signIn, signOut } = authClient;
