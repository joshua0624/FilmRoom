import 'next-auth';

declare module 'next-auth' {
  interface Session {
    user: {
      isGuest?: boolean;
      isRoster?: boolean;
      id: string;
      name: string;
      email: string | null;
    };
  }

  interface User {
    isRoster?: boolean;
    id: string;
    name: string;
    email: string | null;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string;
    name: string;
  }
}





