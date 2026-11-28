export function PageHeader({ title }: { title: string }) {
  return (
    <header className="flex min-h-16 items-center border-b bg-header px-3.5 md:min-h-[72px] md:px-6">
      <h1 className="text-xl font-bold tracking-[-0.02em] rtl:tracking-normal">{title}</h1>
    </header>
  )
}
