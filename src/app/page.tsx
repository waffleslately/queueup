import { CreateListForm } from "@/components/CreateListForm";
import { DeviceLists } from "@/components/DeviceLists";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-lg px-4 py-8 sm:py-12">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          QueueUp
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Shared sign-up lists that never overwrite anyone&apos;s name.
        </p>
      </header>

      <CreateListForm />
      <DeviceLists />
    </main>
  );
}
