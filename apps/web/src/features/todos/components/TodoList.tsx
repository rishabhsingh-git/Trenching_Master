import { Todo } from "@/features/todos/types";
import { Button } from "@/components/ui/Button";

type TodoListProps = {
  todos: Todo[];
  onToggle: (todo: Todo) => void;
  onDelete: (id: string) => void;
};

export function TodoList({ todos, onToggle, onDelete }: TodoListProps) {
  return (
    <div className="space-y-3">
      {todos.map((todo) => (
        <div
          key={todo.id}
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900">{todo.title}</p>
            {todo.description ? (
              <p className="text-xs text-slate-500">{todo.description}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => onToggle(todo)}
            >
              {todo.completed ? "Mark active" : "Mark done"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => onDelete(todo.id)}>
              Remove
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

