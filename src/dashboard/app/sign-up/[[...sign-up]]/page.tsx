export default function SignUpPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="text-2xl font-semibold">Sign up</h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Local mode does not require registration.
      </p>
      <a
        href="/projects"
        className="mt-6 inline-flex justify-center rounded bg-[var(--accent)] px-4 py-2 font-medium text-black"
      >
        Enter control room
      </a>
    </main>
  );
}
