import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createTodo, deleteTodo, fetchTodos, updateTodo } from "@/features/todos/api";
import { TodoInput } from "@/features/todos/types";

export const todoKeys = {
  all: ["todos"] as const,
  list: () => [...todoKeys.all, "list"] as const,
};

export function useTodos() {
  return useQuery({
    queryKey: todoKeys.list(),
    queryFn: fetchTodos,
  });
}

export function useCreateTodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TodoInput) => createTodo(input),
    // Invalidate list to keep cache consistent after writes.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: todoKeys.list() }),
  });
}

export function useUpdateTodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<TodoInput> }) =>
      updateTodo(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: todoKeys.list() }),
  });
}

export function useDeleteTodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTodo(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: todoKeys.list() }),
  });
}

