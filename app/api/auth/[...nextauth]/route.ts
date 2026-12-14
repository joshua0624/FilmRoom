import { rosterLogin } from '@/lib/roster';
import NextAuth, { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { getUserByUsername, verifyPassword } from '@/lib/auth';

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      id: 'roster', name: 'Roster',
      credentials: { invite: { type: 'text' }, playerId: { type: 'text' } },
      async authorize(credentials) {
        if (!credentials?.invite || !credentials.playerId) return null;
        return rosterLogin(credentials.invite, credentials.playerId);
      },
    }),
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        username: { label: 'Username', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) {
          return null;
        }

        // Handle guest mode
        if (credentials.username === 'guest' && credentials.password === 'guest-mode-access') {
          return {
            id: 'guest',
            name: 'Guest',
            email: null,
          };
        }

        const user = await getUserByUsername(credentials.username);

        if (!user?.passwordHash || user.rosterId) {
          return null;
        }

        const isValid = await verifyPassword(
          credentials.password,
          user.passwordHash
        );

        if (!isValid) {
          return null;
        }

        return {
          id: user.id,
          name: user.username,
          email: null,
        };
      },
    }),
  ],
  session: {
    strategy: 'jwt',
    maxAge: 90 * 24 * 60 * 60,
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.isRoster = Boolean(user.isRoster);
        token.name = user.name;
        token.isGuest = user.id === 'guest';
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.name = token.name as string;
        session.user.isGuest = Boolean(token.isGuest);
        session.user.isRoster = Boolean(token.isRoster);
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };





