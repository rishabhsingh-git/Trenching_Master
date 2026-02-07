import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { TodoInputSchema } from "@/features/todos/schema";
import { TodoInput } from "@/features/todos/types";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";

type TodoFormProps = {
  onSubmit: (data: TodoInput) => void;
  isLoading?: boolean;
};

export function TodoForm({ onSubmit, isLoading }: TodoFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<TodoInput>({
    resolver: zodResolver(TodoInputSchema),
    defaultValues: { title: "", description: "" },
  });

  const handleFormSubmit = (data: TodoInput) => {
    onSubmit(data);
    reset();
  };

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
      <TextInput
        label="Title"
        placeholder="Add a todo"
        error={errors.title?.message}
        {...register("title")}
      />
      <TextInput
        label="Description"
        placeholder="Optional description"
        error={errors.description?.message}
        {...register("description")}
      />
      <Button type="submit" disabled={isLoading}>
        {isLoading ? "Saving..." : "Create Todo"}
      </Button>
    </form>
  );
}

