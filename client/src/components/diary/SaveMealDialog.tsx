import { useEffect, useState } from 'react';
import { BookmarkPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

export function SaveMealDialog({
  open, defaultName, itemCount, onSave, onClose,
}: {
  open: boolean;
  defaultName: string;
  itemCount: number;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(defaultName);
  useEffect(() => {
    if (open) setName(defaultName);
  }, [open, defaultName]);
  const valid = name.trim().length > 0 && name.trim().length <= 60;
  const save = () => {
    if (!valid) return;
    onSave(name.trim());
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2">
            <BookmarkPlus className="h-5 w-5 text-primary" /> Save as meal
          </DialogTitle>
          <DialogDescription>
            Save these {itemCount} item{itemCount === 1 ? '' : 's'} as a meal you can add again with one tap.
          </DialogDescription>
        </DialogHeader>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          placeholder="e.g. Chickpea pasta with tofu"
          maxLength={60}
          autoFocus
          className="h-11 text-base"
        />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!valid}>Save meal</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
