import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listEnumOptionLists, saveEnumOptions } from "@/api/dropdownOptions";
import type { EnumOption } from "@/api/systemConfig";

const LISTS_KEY = ["system_config", "enum_options", "lists"] as const;

export function useEnumOptionLists() {
  return useQuery({ queryKey: LISTS_KEY, queryFn: listEnumOptionLists });
}

export function useSaveEnumOptions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, options }: { name: string; options: EnumOption[] }) =>
      saveEnumOptions(name, options),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: LISTS_KEY });
      qc.invalidateQueries({ queryKey: ["enum_options", vars.name] });
    },
  });
}
