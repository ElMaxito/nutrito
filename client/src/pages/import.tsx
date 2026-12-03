import { Upload } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';

export default function ImportPage() {
  return (
    <div>
      <PageHeader icon={Upload} title="Import" />
      <div className="space-y-4 rounded-xl border border-gray-100 bg-white p-5 shadow-md">
        <p>Importing a JSON backup of your diary, meals, items, goals and weight is coming soon.</p>
        <p className="text-sm text-muted-foreground">
          In the meantime you can already download your data from the account menu → <strong>Export my data</strong>.
        </p>
      </div>
    </div>
  );
}
