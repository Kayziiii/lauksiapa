import { CreateBillForm } from "@/components/create-bill-form";
import { DemoBillButton } from "@/components/demo-bill-button";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 py-6">
      <header className="flex flex-col gap-1.5 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">LaukSiapa</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Resit splitter tanpa daftar untuk geng bilik — tanda lauk sendiri, terus dapat DuitNow QR.
        </p>
      </header>

      <DemoBillButton />

      <CreateBillForm />
    </main>
  );
}
