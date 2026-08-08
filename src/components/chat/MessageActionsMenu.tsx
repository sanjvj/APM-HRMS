import { MoreHorizontal, Reply, Forward, Copy, Trash2, ListTodo } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ChatMessage } from "@/api/chat";

interface Props {
  message: ChatMessage;
  mine: boolean;
  onReply: () => void;
  onForward: () => void;
  onAddTask: () => void;
  onDelete: () => void;
}

export function MessageActionsMenu({ message, mine, onReply, onForward, onAddTask, onDelete }: Props) {
  const copy = async () => {
    if (!message.content) return;
    try {
      await navigator.clipboard.writeText(message.content);
    } catch {
      /* ignore */
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="More actions"
          title="More actions"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={mine ? "end" : "start"} className="w-48">
        <DropdownMenuItem onSelect={onReply}>
          <Reply className="mr-2 h-4 w-4" /> Reply
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onForward}>
          <Forward className="mr-2 h-4 w-4" /> Forward
        </DropdownMenuItem>
        {message.content && (
          <DropdownMenuItem onSelect={copy}>
            <Copy className="mr-2 h-4 w-4" /> Copy
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={onAddTask}>
          <ListTodo className="mr-2 h-4 w-4" /> Add this as Task
        </DropdownMenuItem>
        {mine && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive">
              <Trash2 className="mr-2 h-4 w-4" /> Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
