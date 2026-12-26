import { onMount } from "solid-js"
import { useArgs } from "../context/args"
import { useToast } from "../ui/toast"

export function SettingsProblemToast() {
  const args = useArgs()
  const toast = useToast()

  onMount(() => {
    if (!args.settingsProblems?.length) return
    toast.show({
      variant: "warning",
      title: "Part of your settings is not used",
      message: args.settingsProblems.join("\n"),
      duration: 20_000,
    })
  })

  return null
}
