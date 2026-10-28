export class AuthError extends Error {
  /** Store an auth error code and HTTP status; zero means no status was supplied. */
  constructor(
    public code: string,
    public status = 0,
  ) {
    super(code);
    this.name = "AuthError";
  }
}

export interface AuthNotice {
  title: string;
  message: string;
  tone?: "error" | "success";
}

/** Map auth error codes to UI messages, using a connection notice for unknown errors. */
export function authNotice(error: unknown): AuthNotice {
  const code = error instanceof AuthError ? error.code : "CONNECTION_ERROR";
  switch (code) {
    case "INVALID_RESPONSE":
      return {
        title: "Unable to load your account.",
        message:
          "The sign-in service returned unexpected account details. Please try again or contact your tournament administrator.",
      };
    case "INVALID_CREDENTIALS":
      return {
        title: "We couldn’t sign you in.",
        message: "Check your email and password and try again.",
      };
    case "INVALID_INPUT":
      return {
        title: "Check your details.",
        message:
          "Enter your email and password without changing their capitalization. Remove any spaces around your email.",
      };
    case "INVALID_CSRF":
      return {
        title: "Please try again.",
        message: "Your form has been refreshed. Please try again.",
      };
    case "CSRF_REFRESH_FAILED":
      return {
        title: "Unable to prepare your request.",
        message:
          "Check your connection and try again. Your previous action was not repeated.",
      };
    case "FORBIDDEN":
      return {
        title: "Access denied.",
        message:
          "Your account does not have permission to perform this action.",
      };
    case "UNAUTHENTICATED":
      return {
        title: "Please sign in again.",
        message: "Your session is no longer active.",
      };
    default:
      return {
        title: "Unable to connect.",
        message: "Check your internet connection and try again.",
      };
  }
}
