import "server-only";
export interface EmailProvider {
  readonly configured: boolean;
  sendPasswordRecovery(email: string, token: string): Promise<void>;
}
// No external delivery adapter ships in this milestone. Configuration cannot
// accidentally enable a real provider. Inject an adapter only in server code.
export const emailProvider: EmailProvider = {
  configured: false,
  async sendPasswordRecovery() {
    throw new Error("Email unavailable");
  },
};
