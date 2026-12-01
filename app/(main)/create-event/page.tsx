/* eslint-disable react-hooks/incompatible-library */
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format } from "date-fns";
import { CalendarIcon, Loader2, Sparkles } from "lucide-react";
import { useConvexMutation, useConvexQuery } from '@/hooks/useConvexQuery';
import { api } from "@/convex/_generated/api";
import { toast } from "sonner";
import { useAuth } from "@clerk/nextjs";
import { combineDateTime } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";
import { currencyName, normalizeCurrencyCode, supportedCurrencyCodes } from "@/lib/currency";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import UpgradeModal from "@/components/upgrade-modal";
import { CATEGORIES } from "@/lib/data";
import AIEventCreator from "./_components/ai-event-creator";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverTrigger,PopoverContent,} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import ImagePicker from "@/components/ImagePicker";
import { SmartImage } from "@/components/SmartImage";
import { MAX_SPONSORS, SponsorEditor, type SponsorValue } from "./_components/sponsor-editor";

// HH:MM in 24h format validator
const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const eventSchema = z.object({
  title: z.string().min(5, "Title must be at least 5 characters"),
  description: z.string().min(20, "Description must be at least 20 characters"),
  category: z.string().min(1, "Please select a category"),
  startDate: z.date({ message: "Start date is required" }),
  endDate: z.date({ message: "End date is required" }),
  startTime: z.string().regex(timeRegex, "Start time must be HH:MM"),
  endTime: z.string().regex(timeRegex, "End time must be HH:MM"),
  locationType: z.enum(["physical", "online"]).default("physical"),
  venue: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(),
  currency: z.string().optional(),
  capacity: z.coerce.number().min(1, "Capacity must be at least 1"),
  ticketType: z.enum(["free", "paid"]).default("free"),
  ticketPrice: z.number().optional(),
  coverImage: z.string().optional(),
  themeColor: z.string().default("#1e3a8a"),
  sponsors: z
    .array(
      z.object({
        name: z
          .string()
          .trim()
          .min(1, "Sponsor name is required")
          .max(60, "Keep sponsor names under 60 characters"),
        logo: z.string().optional(),
      })
    )
    .max(MAX_SPONSORS, `An event can list at most ${MAX_SPONSORS} sponsors`)
    .default([]),
}).superRefine((data, ctx) => {
  if (data.ticketType === "paid" && !/^[A-Z]{3}$/.test(data.currency ?? "")) {
    ctx.addIssue({
      path: ["currency"],
      code: "custom",
      message: "Choose a currency",
    });
  }

  if (data.locationType !== "physical") return;

  if (!data.country?.trim()) {
    ctx.addIssue({
      path: ["country"],
      code: "custom",
      message: "Country is required for a physical event",
    });
  }
  if (!data.city?.trim()) {
    ctx.addIssue({
      path: ["city"],
      code: "custom",
      message: "City is required for a physical event",
    });
  }
});

export default function CreateEventPage() {
  const router = useRouter();
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<"color" | "header" | "limit">("limit"); 

  const { has } = useAuth();
  const hasPro = has?.({ plan: "pro" });

  const { data: currentUser } = useConvexQuery(api.users.getCurrentUser);
  const { mutate: createEvent, isLoading } = useConvexMutation(
    api.events.createEvent
  );
  const { mutate: generateUploadUrl } = useConvexMutation(
    api.events.generateUploadUrl
  );

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<z.input<typeof eventSchema>>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      locationType: "physical",
      ticketType: "free",
      capacity: 50,
      themeColor: "#1e3a8a",
      category: "",
      country: "",
      currency: "",
      state: "",
      city: "",
      startTime: "",
      endTime: "",
    },
  });

  const themeColor = watch("themeColor");
  const ticketType = watch("ticketType");
  const selectedCountry = watch("country");
  const selectedState = watch("state");
  const currency = watch("currency");
  const ticketPrice = watch("ticketPrice");
  const startDate = watch("startDate");
  const endDate = watch("endDate");
  const coverImage = watch("coverImage");
  const sponsors = watch("sponsors") ?? [];

  // `country-state-city` ships a worldwide dataset. Loading it lazily keeps it
  // out of this route's first-load bundle, which Next would otherwise prefetch
  // from every public page that links here (NFR-003).
  const [geo, setGeo] = useState<typeof import("country-state-city") | null>(null);

  useEffect(() => {
    let cancelled = false;

    import("country-state-city")
      .then((module) => {
        if (!cancelled) setGeo(module);
      })
      .catch(() => {
        /* the picker stays empty rather than breaking the form */
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const { data: platformDefaults } = useConvexQuery(
    api.platform.getPublicDefaults
  );

  // The platform default is only a starting point; the organizer can change it.
  useEffect(() => {
    if (currency) return;
    const fallback = normalizeCurrencyCode(platformDefaults?.defaultCurrency);
    if (fallback) setValue("currency", fallback);
  }, [platformDefaults, currency, setValue]);

  const countries = useMemo(
    () =>
      geo
        ? geo.Country.getAllCountries()
            .map((country) => ({
              code: country.isoCode,
              name: country.name,
            }))
            .sort((a, b) => a.name.localeCompare(b.name))
        : [],
    [geo]
  );

  const countryCode = useMemo(
    () => countries.find((country) => country.name === selectedCountry)?.code ?? null,
    [countries, selectedCountry]
  );

  const userStates = useMemo(
    () => (geo && countryCode ? geo.State.getStatesOfCountry(countryCode) : []),
    [geo, countryCode]
  );

  const regionCode = useMemo(
    () => userStates.find((state) => state.name === selectedState)?.isoCode ?? null,
    [userStates, selectedState]
  );

  const cities = useMemo(() => {
    if (!geo || !countryCode) return [];
    const list = regionCode
      ? geo.City.getCitiesOfState(countryCode, regionCode)
      : geo.City.getCitiesOfCountry(countryCode) ?? [];
    return list.slice(0, 500);
  }, [geo, countryCode, regionCode]);

  const currencyCodes = useMemo(() => supportedCurrencyCodes(), []);

  // Color presets - show all for Pro, only default for Free
  const colorPresets = [
    "#1e3a8a", // Default color (always available)
    ...(hasPro ? ["#4c1d95", "#065f46", "#92400e", "#7f1d1d", "#831843"] : []),
  ];

  const handleColorClick = (color: string) => {
    if (color !== "#1e3a8a" && !hasPro) {
      setUpgradeReason("color");
      setShowUpgradeModal(true);
      return;
    }
    setValue("themeColor", color);
  };

  const onSubmit = async (data: z.input<typeof eventSchema>) => {
    try {
      if (!data.startDate || !data.endDate) {
        toast.error("Please pick your calendar dates explicitly first.");
        return;
      }

      const start = combineDateTime(new Date(data.startDate), data.startTime || "00:00");
      const end = combineDateTime(new Date(data.endDate), data.endTime || "00:00");

      if (!start || !end) {
        toast.error("Please select both date and time for start and end.");
        return;
      }
      if (end.getTime() <= start.getTime()) {
        toast.error("End date/time must be after start date/time.");
        return;
      }

      const currentCreatedCount = currentUser?.freeEventsCreated ?? 0;

      if (!hasPro && currentCreatedCount >= 1) {
        setUpgradeReason("limit");
        setShowUpgradeModal(true);
        return;
      }

      if (data.themeColor !== "#1e3a8a" && !hasPro) {
        setUpgradeReason("color");
        setShowUpgradeModal(true);
        return;
      }

      await createEvent({
        title: data.title,
        description: data.description,
        category: data.category,
        tags: [data.category],
        startDate: start.getTime(),
        endDate: end.getTime(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        locationType: data.locationType || "physical",
        venue: data.venue || undefined,
        address: data.address || undefined,
        city: data.locationType === "physical" ? data.city : undefined,
        state:
          data.locationType === "physical" ? data.state || undefined : undefined,
        country: data.locationType === "physical" ? data.country : undefined,
        currency: data.currency || undefined,
        capacity: Number(data.capacity),
        ticketType: data.ticketType || "free",
        ticketPrice: data.ticketPrice || undefined,
        coverImage: data.coverImage || undefined,
        themeColor: data.themeColor,
        sponsors: (data.sponsors ?? [])
          .filter((sponsor) => sponsor.name.trim().length > 0)
          .map((sponsor) => ({ name: sponsor.name.trim(), logo: sponsor.logo })),
        hasPro,
      });

      toast.success("Event created successfully! 🎉");
      router.push("/my-events");
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to create event";
      toast.error(errorMessage);
    }
  };

  interface AIGeneratedEventData {
    title: string;
    description: string;
    category: string;
    suggestedCapacity: number;
    suggestedTicketType: "free" | "paid";
  }

  const handleAIGenerate = (generatedData: AIGeneratedEventData) => {
    setValue("title", generatedData.title);
    setValue("description", generatedData.description);
    setValue("category", generatedData.category);
    setValue("capacity", generatedData.suggestedCapacity);
    setValue("ticketType", generatedData.suggestedTicketType);
    toast.success("Event details filled! Customize as needed.");
  };

  return (
    <div
      className="min-h-screen transition-colors duration-300 px-6 py-8 -mt-6 md:-mt-16 lg:-mt-5 lg:rounded-md"
      style={{ backgroundColor: themeColor }}
    >
      {/* Header */}
      <div className="max-w-6xl mx-auto flex flex-col gap-5 md:flex-row justify-between mb-10">
        <div>
          <h1 className="text-4xl font-bold">Create Event</h1>
          {!hasPro && (
            <p className="text-sm text-muted-foreground mt-2">
              Free: {currentUser?.freeEventsCreated || 0}/1 events created
            </p>
          )}
        </div>
        <AIEventCreator onEventGenerated={handleAIGenerate} />
      </div>

      <div className="max-w-6xl mx-auto grid md:grid-cols-[320px_1fr] gap-10">
        {/* LEFT: Image + Theme */}
        <div className="space-y-6">
          <div
            className="aspect-square w-full rounded-xl overflow-hidden flex items-center justify-center cursor-pointer border"
            onClick={() => setShowImagePicker(true)}
          >
            {coverImage ? (
              <SmartImage
                src={coverImage}
                alt="Cover"
                className="w-full h-full object-cover"
                width={500}
                height={500}
              />
            ) : (
              <span className="opacity-60 text-sm">
                Click to add cover image
              </span>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm">Theme Color</Label>
              {!hasPro && (
                <Badge variant="secondary" className="text-xs gap-1">
                  <Sparkles className="w-3 h-3" />
                  Pro
                </Badge>
              )}
            </div>
            <div className="flex gap-2 flex-wrap">
              {colorPresets.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`w-10 h-10 rounded-full border-2 transition-all ${
                    !hasPro && color !== "#1e3a8a"
                      ? "opacity-40 cursor-not-allowed"
                      : "hover:scale-110"
                  }`}
                  style={{
                    backgroundColor: color,
                    borderColor: themeColor === color ? "white" : "transparent",
                  }}
                  onClick={() => handleColorClick(color)}
                  title={
                    !hasPro && color !== "#1e3a8a"
                      ? "Upgrade to Pro for custom colors"
                      : ""
                  }
                />
              ))}
              {!hasPro && (
                <button
                  type="button"
                  onClick={() => {
                    setUpgradeReason("color");
                    setShowUpgradeModal(true);
                  }}
                  className="w-10 h-10 rounded-full border-2 border-dashed border-purple-300 flex items-center justify-center hover:border-purple-500 transition-colors"
                  title="Unlock more colors with Pro"
                >
                  <Sparkles className="w-5 h-5 text-purple-400" />
                </button>
              )}
            </div>
            {!hasPro && (
              <p className="text-xs text-muted-foreground">
                Upgrade to Pro to unlock custom theme colors
              </p>
            )}
          </div>
        </div>

        {/* RIGHT: Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
          {/* Title */}
          <div>
            <Input
              {...register("title")}
              placeholder="Event Name"
              className="text-3xl font-semibold bg-transparent border-none focus-visible:ring-0"
            />
            {errors.title && (
              <p className="text-sm text-red-400 mt-1">
                {errors.title.message}
              </p>
            )}
          </div>

          {/* Date + Time */}
          <div className="grid grid-cols-2 gap-6">
            {/* Start */}
            <div className="space-y-2">
              <Label className="text-sm">Start</Label>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Popover>
                  <PopoverTrigger className="w-full h-10 px-4 py-2 inline-flex items-center justify-between whitespace-nowrap rounded-md text-sm font-medium border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground transition-colors">
                    {startDate ? format(new Date(startDate), "PPP") : "Pick date"}
                    <CalendarIcon className="w-4 h-4 opacity-60" />
                  </PopoverTrigger>
                  <PopoverContent className="p-0 w-auto" align="start">
                    <Calendar
                      mode="single"
                      selected={startDate ? new Date(startDate) : undefined}
                      onSelect={(date) => {
                        if (date) setValue("startDate", date);
                      }}
                    />
                  </PopoverContent>
                </Popover>
                <Input
                  type="time"
                  {...register("startTime")}
                  placeholder="hh:mm"
                />
              </div>
              {(errors.startDate || errors.startTime) && (
                <p className="text-sm text-red-400">
                  {errors.startDate?.message || errors.startTime?.message}
                </p>
              )}
            </div>

            {/* End */}
            <div className="space-y-2">
              <Label className="text-sm">End</Label>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Popover>
                  <PopoverTrigger className="w-full h-10 px-4 py-2 inline-flex items-center justify-between whitespace-nowrap rounded-md text-sm font-medium border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground transition-colors">
                    {endDate ? format(new Date(endDate), "PPP") : "Pick date"}
                    <CalendarIcon className="w-4 h-4 opacity-60" />
                  </PopoverTrigger>
                  <PopoverContent className="p-0 w-auto" align="start">
                    <Calendar
                      mode="single"
                      selected={endDate ? new Date(endDate) : undefined}
                      onSelect={(date) => {
                        if (date) setValue("endDate", date);
                      }}
                      disabled={(date) => date < (startDate ? new Date(startDate) : new Date())}
                    />
                  </PopoverContent>
                </Popover>
                <Input
                  type="time"
                  {...register("endTime")}
                  placeholder="hh:mm"
                />
              </div>
              {(errors.endDate || errors.endTime) && (
                <p className="text-sm text-red-400">
                  {errors.endDate?.message || errors.endTime?.message}
                </p>
              )}
            </div>
          </div>

          {/* Category */}
          <div className="space-y-2">
            <Label className="text-sm">Category</Label>
            <Select 
              value={watch("category") || ""} 
              onValueChange={(val) => setValue("category", val || "")}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.icon} {cat.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.category && (
              <p className="text-sm text-red-400">{errors.category.message}</p>
            )}
          </div>

          {/* Location */}
          <div className="space-y-3">
            <Label className="text-sm">Location</Label>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="country" className="text-xs text-muted-foreground">
                  Country
                </Label>
                <Select
                  value={selectedCountry || ""}
                  onValueChange={(val) => {
                    setValue("country", val ?? "", { shouldValidate: true });
                    setValue("state", "");
                    setValue("city", "");
                  }}
                >
                  <SelectTrigger id="country" className="w-full">
                    <SelectValue
                      placeholder={geo ? "Select country" : "Loading countries…"}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {countries.map((country) => (
                      <SelectItem key={country.code} value={country.name}>
                        {country.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.country && (
                  <p className="text-sm text-red-400">{errors.country.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="state" className="text-xs text-muted-foreground">
                  State / Region
                </Label>
                {userStates.length > 0 ? (
                  <Select
                    value={selectedState || ""}
                    onValueChange={(val) => {
                      setValue("state", val || "");
                      setValue("city", "");
                    }}
                  >
                    <SelectTrigger id="state" className="w-full">
                      <SelectValue placeholder="Select state" />
                    </SelectTrigger>
                    <SelectContent>
                      {userStates.map((state) => (
                        <SelectItem key={state.isoCode} value={state.name}>
                          {state.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="state"
                    {...register("state")}
                    placeholder={
                      selectedCountry
                        ? "Region (optional)"
                        : "Select a country first"
                    }
                    disabled={!selectedCountry}
                  />
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="city" className="text-xs text-muted-foreground">
                  City
                </Label>
                <Input
                  id="city"
                  list="create-event-cities"
                  {...register("city")}
                  placeholder={selectedCountry ? "City" : "Select a country first"}
                  autoComplete="off"
                  disabled={!selectedCountry}
                />
                <datalist id="create-event-cities">
                  {cities.map((city) => (
                    <option
                      key={`${city.name}-${city.stateCode}-${city.latitude}`}
                      value={city.name}
                    />
                  ))}
                </datalist>
                {errors.city && (
                  <p className="text-sm text-red-400">{errors.city.message}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Type the city if it is not listed.
                </p>
              </div>
            </div>

            {selectedCountry && userStates.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No regions are listed for {selectedCountry}; type the region if
                you need one.
              </p>
            )}

            <div className="space-y-2 mt-6">
              <Label className="text-sm">Venue Details</Label>

              <Input
                {...register("venue")}
                placeholder="Venue link (Google Maps Link)"
                type="url"
              />
              {errors.venue && (
                <p className="text-sm text-red-400">{errors.venue.message}</p>
              )}

              <Input
                {...register("address")}
                placeholder="Full address / street / building (optional)"
              />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea
              {...register("description")}
              placeholder="Tell people about your event..."
              rows={4}
            />
            {errors.description && (
              <p className="text-sm text-red-400">
                {errors.description.message}
              </p>
            )}
          </div>

          {/* Ticketing */}
          <div className="space-y-3">
            <Label className="text-sm">Tickets</Label>
            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  value="free"
                  {...register("ticketType")}
                  defaultChecked
                />{" "}
                Free
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" value="paid" {...register("ticketType")} />{" "}
                Paid
              </label>
            </div>

            {ticketType === "paid" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label
                    htmlFor="currency"
                    className="text-xs text-muted-foreground"
                  >
                    Currency
                  </Label>
                  <Select
                    value={currency || ""}
                    onValueChange={(val) =>
                      setValue("currency", val ?? "", { shouldValidate: true })
                    }
                  >
                    <SelectTrigger id="currency" className="w-full">
                      <SelectValue placeholder="Select currency" />
                    </SelectTrigger>
                    <SelectContent>
                      {currencyCodes.map((code) => (
                        <SelectItem key={code} value={code}>
                          {code} — {currencyName(code)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.currency && (
                    <p className="text-sm text-red-400">
                      {errors.currency.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor="ticketPrice"
                    className="text-xs text-muted-foreground"
                  >
                    Price ({currency || "choose a currency"})
                  </Label>
                  <Input
                    id="ticketPrice"
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="0"
                    {...register("ticketPrice", { valueAsNumber: true })}
                  />
                  {Number(ticketPrice) > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Buyers see{" "}
                      {formatCurrency(Number(ticketPrice), {
                        currency: currency || "USD",
                      })}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Capacity */}
          <div className="space-y-2">
            <Label className="text-sm">Capacity</Label>
            <Input
              type="number"
              {...register("capacity", { valueAsNumber: true })}
              placeholder="Ex: 100"
            />
            {errors.capacity && (
              <p className="text-sm text-red-400">{errors.capacity.message}</p>
            )}
          </div>

          {/* Sponsors */}
          <SponsorEditor
            value={sponsors as SponsorValue[]}
            onChange={(next) =>
              setValue("sponsors", next, { shouldValidate: true })
            }
            error={errors.sponsors?.message}
            nameErrors={sponsors.map(
              (_, index) => errors.sponsors?.[index]?.name?.message
            )}
            getUploadUrl={() => generateUploadUrl({})}
          />

          {/* Submit */}
          <Button
            type="submit"
            disabled={isLoading}
            className="w-full py-6 text-lg rounded-xl"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Creating...
              </>
            ) : (
              "Create Event"
            )}
          </Button>
        </form>
      </div>

      {/* Unsplash Picker */}
      {showImagePicker && (
        <ImagePicker
          isOpen={showImagePicker}
          onClose={() => setShowImagePicker(false)}
          onSelect={(url) => {
            setValue("coverImage", url);
            setShowImagePicker(false);
          }}
        />
      )}

      {/* Upgrade Modal */}
      <UpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        trigger={upgradeReason}
      />
    </div>
  );
}