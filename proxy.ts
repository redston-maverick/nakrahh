import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "@/lib/supabase/env";

/** Pages anyone may open, signed in or not. */
const PUBLIC_PREFIXES = ["/try-on", "/diwali", "/recipe"];

function isPublic(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * Runs before every page: refreshes the Supabase session cookie and keeps
 * signed-out visitors on /login and signed-in users off it.
 */
export async function proxy(request: NextRequest) {
  // The customer nail try-on is public. Letting it through before any session
  // work means one less round trip for the customer, and it keeps working even
  // if Supabase is unreachable. Staff signed in elsewhere are unaffected: their
  // cookie is refreshed on the next scheduler page.
  if (isPublic(request.nextUrl.pathname)) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const { url: supabaseUrl, key: supabaseKey } = supabaseEnv();

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const onLogin = request.nextUrl.pathname === "/login";

  if (!signedIn && !onLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  if (signedIn && onLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Skip static assets and Vercel's own analytics endpoints so they work while signed out.
  matcher: ["/((?!_next/static|_next/image|_vercel|.*\\.(?:png|svg|ico|webmanifest)$).*)"],
};
