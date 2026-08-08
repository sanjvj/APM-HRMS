import { useState } from "react";
import { Reply, Forward, Copy, Trash2, ListTodo } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/api/chat";

const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "🙏", "🎉"];

interface Props {
  message: ChatMessage | null;
  mine: boolean;
  onOpenChange: (open: boolean) => void;
  onReply: () => void;
  onForward: () => void;
  onAddTask: () => void;
  onDelete: () => void;
  onReact: (emoji: string) => void;
}

export function MessageActionsSheet({ message, mine, onOpenChange, onReply, onForward, onAddTask, onDelete, onReact }: Props) {

  const [confirmDelete, setConfirmDelete] = useState(false);
  const open = !!message;

  const copy = async () => {
    if (!message?.content) return;
    try {
      await navigator.clipboard.writeText(message.content);
    } catch {
      /* ignore */
    }
    onOpenChange(false);
  };

  const Item = ({
    icon: Icon,
    label,
    onClick,
    destructive,
  }: { icon: typeof Reply; label: string; onClick: () => void; destructive?: boolean }) => (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm transition-colors hover:bg-muted",
        destructive && "text-destructive",
      )}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );

  return (
    <Sheet
      open={open}
      onOpenChange={(v) => {
        if (!v) setConfirmDelete(false);
        onOpenChange(v);
      }}
    >
      <SheetContent side="bottom" className="rounded-t-2xl pb-safe">
        <SheetHeader className="pb-2">
          <SheetTitle className="text-left text-sm font-medium text-muted-foreground">
            {message?.content
              ? message.content.slice(0, 70)
              : message?.file_name
                ? `📎 ${message.file_name}`
                : "Message"}
          </SheetTitle>
        </SheetHeader>

        <div className="mb-2 flex items-center justify-between gap-1 px-1">
          {QUICK_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => {
                onReact(e);
                onOpenChange(false);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-full text-xl transition hover:bg-muted"
            >
              {e}
            </button>
          ))}
        </div>

        <div className="space-y-0.5">
          <Item icon={Reply} label="Reply" onClick={onReply} />
          <Item icon={Forward} label="Forward" onClick={onForward} />
          {message?.content && <Item icon={Copy} label="Copy" onClick={copy} />}
          <Item icon={ListTodo} label="Add this as Task" onClick={onAddTask} />

          {mine &&
            (confirmDelete ? (
              <Item icon={Trash2} label="Tap again to delete for everyone" onClick={onDelete} destructive />
            ) : (
              <Item icon={Trash2} label="Delete" onClick={() => setConfirmDelete(true)} destructive />
            ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
