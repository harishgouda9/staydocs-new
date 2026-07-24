"use client";

/**
 * Property + rooms form — ONE component behind both creation flows (docs/12 P2):
 * the auth onboarding screen (the owner's first property) and the in-app
 * "Add a property" screen. They differ only in the submit label and where they go
 * afterwards, never in what they write, so neither can drift from the other.
 *
 * A new property always starts on the free plan, so the server caps it at the free
 * room limit — the error surfaces here as friendly copy.
 */
import { useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { createPropertyWithRooms } from "@/lib/actions/properties";

const roomSchema = z.object({
  name: z.string().trim().min(1, "Name this room"),
  capacity: z.number({ message: "Enter a number" }).int().min(1, "At least 1").max(20, "Too many"),
  defaultPrice: z.number({ message: "Enter a number" }).min(0, "Can't be negative"),
});

const schema = z.object({
  propertyName: z.string().trim().min(2, "Enter your property name"),
  location: z.string().trim(),
  rooms: z.array(roomSchema).min(1, "Add at least one room"),
});
type Values = z.infer<typeof schema>;

const emptyRoom = { name: "", capacity: 2, defaultPrice: 0 };

export function PropertyRoomsForm({
  submitLabel = "Continue",
  onCreated,
}: {
  submitLabel?: string;
  /** Called with the new property's id once it (and its rooms) are saved. */
  onCreated: (propertyId: string) => void | Promise<void>;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { propertyName: "", location: "", rooms: [{ ...emptyRoom }] },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "rooms" });

  async function onSubmit(values: Values) {
    setFormError(null);
    const result = await createPropertyWithRooms({
      propertyName: values.propertyName,
      location: values.location,
      rooms: values.rooms,
    });
    if (result.ok) {
      await onCreated(result.propertyId);
    } else {
      setFormError(result.error);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-4">
        <Input
          label="Property name"
          placeholder="Sunrise Homestay"
          error={errors.propertyName?.message}
          {...register("propertyName")}
        />
        <Input
          label="Location"
          placeholder="Town or city"
          error={errors.location?.message}
          {...register("location")}
        />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-ink">Rooms</h2>
          <span className="text-[13px] text-ink-2">{fields.length} added</span>
        </div>

        <div className="flex flex-col gap-3">
          {fields.map((field, i) => (
            <div key={field.id} className="rounded-card border border-hairline bg-surface p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[13px] font-medium text-ink-2">Room {i + 1}</span>
                {fields.length > 1 && (
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    aria-label={`Remove room ${i + 1}`}
                    className="text-ink-3 hover:text-brick"
                  >
                    <Trash2 size={18} strokeWidth={1.75} />
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <Input
                  label="Name"
                  placeholder="Deluxe 101"
                  error={errors.rooms?.[i]?.name?.message}
                  {...register(`rooms.${i}.name` as const)}
                />
                <div className="flex gap-3">
                  <div className="flex-1">
                    <Input
                      label="Sleeps"
                      type="number"
                      inputMode="numeric"
                      error={errors.rooms?.[i]?.capacity?.message}
                      {...register(`rooms.${i}.capacity` as const, { valueAsNumber: true })}
                    />
                  </div>
                  <div className="flex-1">
                    <Input
                      label="Price per night"
                      type="number"
                      inputMode="numeric"
                      error={errors.rooms?.[i]?.defaultPrice?.message}
                      {...register(`rooms.${i}.defaultPrice` as const, { valueAsNumber: true })}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <Button
          type="button"
          variant="ghost"
          onClick={() => append({ ...emptyRoom })}
          className="mt-3 px-0 text-sage"
        >
          <Plus size={18} strokeWidth={1.75} />
          Add another room
        </Button>
        {typeof errors.rooms?.message === "string" && (
          <p className="mt-1 text-[13px] text-brick">{errors.rooms.message}</p>
        )}
      </div>

      {formError && (
        <p role="alert" className="text-[13px] text-brick">
          {formError}
        </p>
      )}

      <Button type="submit" fullWidth loading={isSubmitting}>
        {submitLabel}
      </Button>
    </form>
  );
}
