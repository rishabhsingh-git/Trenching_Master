import { Seo } from "@/components/seo/Seo";
import { ErrorState } from "@/components/ui/ErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { TodoForm } from "@/features/todos/components/TodoForm";
import { TodoList } from "@/features/todos/components/TodoList";
import {
  useCreateTodo,
  useDeleteTodo,
  useTodos,
  useUpdateTodo,
} from "@/features/todos/queries";

export default function TodosPage() {
  const { data, isLoading, isError, error, refetch } = useTodos();
  const createTodoMutation = useCreateTodo();
  const updateTodoMutation = useUpdateTodo();
  const deleteTodoMutation = useDeleteTodo();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (isError) {
    return (
      <ErrorState
        description={error instanceof Error ? error.message : undefined}
        onRetry={() => refetch()}
      />
    );
  }

  const todos = data ?? [];

  return (
    <div className="space-y-8">
      <Seo title="Todos" description="CRUD-ready module with React Query." />
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold text-slate-900">Todos</h1>
        <p className="mt-2 text-sm text-slate-600">
          Demonstrates React Query mutations, cache invalidation, and form validation.
        </p>
      </section>
      <section className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Create todo</h2>
          <p className="mt-1 text-sm text-slate-500">
            Validated with Zod + React Hook Form.
          </p>
          <div className="mt-4">
            <TodoForm
              onSubmit={(input) => createTodoMutation.mutate(input)}
              isLoading={createTodoMutation.isPending}
            />
          </div>
        </div>
        <div className="space-y-4">
          {todos.length === 0 ? (
            <EmptyState
              title="No todos yet"
              description="Create your first todo to see query caching in action."
            />
          ) : (
            <TodoList
              todos={todos}
              onToggle={(todo) =>
                updateTodoMutation.mutate({
                  id: todo.id,
                  input: { completed: !todo.completed },
                })
              }
              onDelete={(id) => deleteTodoMutation.mutate(id)}
            />
          )}
        </div>
      </section>
    </div>
  );
}

