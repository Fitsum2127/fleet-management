export default function PageBanner({ title, subtitle, icon: Icon }) {
  return (
    <section className="bg-gradient-to-br from-primary to-blue-900 text-white dark:from-navy dark:to-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:py-16">
        {Icon && <Icon className="mb-4 h-10 w-10 text-blue-300" />}
        <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-3 max-w-2xl text-blue-100">{subtitle}</p>}
      </div>
    </section>
  );
}