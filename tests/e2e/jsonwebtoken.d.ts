declare module 'jsonwebtoken' {
  export function sign(
    payload: object,
    secret: string,
    options?: { expiresIn?: string | number },
  ): string;
}
