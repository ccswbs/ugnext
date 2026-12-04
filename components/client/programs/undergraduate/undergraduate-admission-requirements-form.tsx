"use client";

import { Typography } from "@uoguelph/react-components/typography";
import { Field, Label } from "@headlessui/react";
import { UndergraduateProgram } from "@/data/drupal/undergraduate-program";
import type {
  UndergraduateAdmissionLocation,
  UndergraduateAdmissionStudentType,
} from "@/data/drupal/undergraduate-admission-requirements";
import {
  createContext,
  Fragment,
  SubmitEventHandler,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { Select, SelectButton, SelectOption, SelectOptions } from "@uoguelph/react-components/select";
import {
  Autocomplete,
  AutocompleteInput,
  AutocompleteOption,
  AutocompleteOptions,
} from "@uoguelph/react-components/autocomplete";
import { useFuzzySearch } from "@/lib/use-fuzzy-search";
import { pluginQPS } from "@orama/plugin-qps";
import { Button } from "@uoguelph/react-components/button";
import { useRouter } from "next/navigation";
import {
  UNDERGRADUATE_ADMISSION_LOCATIONS_NODE_PATH,
  UNDERGRADUATE_ADMISSION_STUDENT_TYPE_NODE_PATH,
  UNDERGRADUATE_PROGRAMS_NODE_PATH,
} from "@/lib/undergraduate-admission-requirements";
import { Radio, RadioGroup } from "@uoguelph/react-components/radio-group";
import { LoadingIndicator } from "@uoguelph/react-components/loading-indicator";
import { twJoin } from "tailwind-merge";
import { Link as LinkComponent } from "@uoguelph/react-components/link";
import { Info } from "@uoguelph/react-components/info";

type UndergraduateAdmissionRequirementsFormContextValue = {
  studentTypes: UndergraduateAdmissionStudentType[];
  studentType: UndergraduateAdmissionStudentType | null;
  setStudentType: (studentType: UndergraduateAdmissionStudentType | null) => void;

  locations: UndergraduateAdmissionLocation[];
  location: UndergraduateAdmissionLocation | null;
  setLocation: (location: UndergraduateAdmissionLocation | null) => void;

  programs: UndergraduateProgram[];
  program: UndergraduateProgram | null;
  setProgram: (program: UndergraduateProgram | null) => void;

  isCanadianCurriculum: boolean;
  setIsCanadianCurriculum: (value: boolean) => void;
};

const UndergraduateAdmissionRequirementsFormContext = createContext<UndergraduateAdmissionRequirementsFormContextValue>(
  {
    studentTypes: [],
    studentType: null,
    setStudentType: () => {},

    locations: [],
    location: null,
    setLocation: () => {},

    programs: [],
    program: null,
    setProgram: () => {},

    isCanadianCurriculum: false,
    setIsCanadianCurriculum: (_value: boolean) => {},
  }
);

type UndergraduateAdmissionRequirementsFormProps = {
  studentTypes: UndergraduateAdmissionStudentType[];
  locations: UndergraduateAdmissionLocation[];
  programs: UndergraduateProgram[];
  isDomesticOnly?: boolean;
};

function UndergraduateAdmissionRequirementsStudentTypeField() {
  const { studentType, studentTypes, setStudentType } = useContext(UndergraduateAdmissionRequirementsFormContext);

  return (
    <Field>
      <Label>
        <Typography type={"h3"} as={"h2"}>
          I am a
        </Typography>
      </Label>

      <Select value={studentType} multiple={false} onChange={setStudentType}>
        <SelectButton>{studentType ? studentType.name : <span>&nbsp;</span>}</SelectButton>

        <SelectOptions anchor="bottom">
          {studentTypes
            .sort((a, b) => a.weight - b.weight)
            .map((type) => (
              <SelectOption key={type.id} value={type}>
                {type.name}
              </SelectOption>
            ))}
        </SelectOptions>
      </Select>
    </Field>
  );
}

function UndergraduateAdmissionRequirementsLocationField() {
  const { setLocation, isCanadianCurriculum } = useContext(UndergraduateAdmissionRequirementsFormContext);

  const [locationType, setLocationType] = useState<"international" | "domestic" | null>(null);

  useEffect(() => {
    setLocation(null);
  }, [locationType]);

  return (
    <>
      <Field>
        <Label>
          <Typography type={"h3"} as={"h2"}>
            I attend/attended high school
          </Typography>
        </Label>

        <Select
          value={locationType}
          onChange={(type) => {
            setLocationType(type);
          }}
        >
          <SelectButton>
            {locationType === "domestic" && "Within Canada"}
            {locationType === "international" && "Outside of Canada"}
            <span>&nbsp;</span>
          </SelectButton>

          <SelectOptions anchor="bottom">
            <SelectOption value="domestic">Within Canada</SelectOption>
            <SelectOption value="international">Outside of Canada</SelectOption>
          </SelectOptions>
        </Select>
      </Field>

      {locationType === "domestic" && <UndergraduateAdmissionRequirementsLocationDomesticField />}

      {locationType === "international" && (
        <>
          <Typography type={"h3"} as={"h2"} className="mb-0">
            Select a curriculum or country:
          </Typography>

          <UndergraduateAdmissionRequirementsLocationCurriculumField />

          {isCanadianCurriculum ? (
            <UndergraduateAdmissionRequirementsLocationDomesticField />
          ) : (
            <UndergraduateAdmissionRequirementsLocationInternationalField />
          )}
        </>
      )}
    </>
  );
}

function UndergraduateAdmissionRequirementsLocationDomesticField() {
  const { locations, location, setLocation } = useContext(UndergraduateAdmissionRequirementsFormContext);

  const domestic = useMemo(() => {
    return locations.filter((location) => location.type === "domestic");
  }, [locations]);

  const [query, setQuery] = useState("");

  return (
    <Field>
      <Label>
        <Typography type={"h3"} as={"h2"}>
          My province/territory of study is/was
        </Typography>
      </Label>

      <Autocomplete value={location} multiple={false} onClose={() => setQuery("")} onChange={setLocation} immediate>
        <AutocompleteInput
          as="input"
          autoComplete="off"
          placeholder="Search by province or territory name."
          onChange={(event) => setQuery(event.target.value.toLowerCase())}
          displayValue={(selected: UndergraduateAdmissionLocation | null) =>
            selected?.type === "domestic" ? (selected?.name ?? "") : ""
          }
        />

        <AutocompleteOptions anchor="bottom" className="max-h-50!">
          {domestic
            .filter((location) => location.name.toLowerCase().includes(query))
            .sort((a, b) => {
              if (a.name === "Ontario") {
                return -1;
              }

              return a.name.localeCompare(b.name);
            })
            .map((location) => (
              <AutocompleteOption key={location.id} value={location} className="flex flex-col">
                {location.name}
              </AutocompleteOption>
            ))}
        </AutocompleteOptions>
      </Autocomplete>
    </Field>
  );
}

function UndergraduateAdmissionRequirementsLocationInternationalField() {
  const { locations, location, setLocation } = useContext(UndergraduateAdmissionRequirementsFormContext);

  const international = useMemo(() => {
    return locations.filter((location) => location.type === "international");
  }, [locations]);

  const [query, setQuery] = useState("");

  return (
    <Field className={twJoin(location?.type === "curriculum" && "opacity-50")}>
      <Label>
        <Typography type={"h3"} as={"h3"}>
          Country
        </Typography>
      </Label>

      <Autocomplete value={location} multiple={false} onClose={() => setQuery("")} onChange={setLocation} immediate>
        <AutocompleteInput
          as="input"
          autoComplete="off"
          placeholder="Search by country name."
          onChange={(event) => setQuery(event.target.value.toLowerCase())}
          displayValue={(selected: UndergraduateAdmissionLocation | null) =>
            selected?.type === "international" ? (selected?.name ?? "") : ""
          }
        />

        <AutocompleteOptions anchor="bottom" className="max-h-50!">
          {international
            .sort((a, b) => a.name.localeCompare(b.name))
            .filter((location) => location.name.toLowerCase().includes(query))
            .map((location) => (
              <AutocompleteOption key={location.id} value={location} className="flex flex-col">
                {location.name}
              </AutocompleteOption>
            ))}
        </AutocompleteOptions>
      </Autocomplete>
    </Field>
  );
}

function UndergraduateAdmissionRequirementsLocationCurriculumField() {
  const { locations, location, setLocation, isCanadianCurriculum, setIsCanadianCurriculum } = useContext(
    UndergraduateAdmissionRequirementsFormContext
  );

  const curriculum = useMemo(() => {
    return locations.filter((location) => location.type === "curriculum");
  }, [locations]);

  const canadianCurriculum = useMemo(() => {
    return curriculum.find((location) => location.name.toLowerCase() === "canadian curriculum") ?? null;
  }, [curriculum]);

  const updateLocation = (value: UndergraduateAdmissionLocation | null) => {
    // Currently Canadian Curriculum should essentially act as a redirect to the domestic option, in future it may have its own requirements, so this will need to be updated.
    if (value?.id === canadianCurriculum?.id) {
      setIsCanadianCurriculum(true);
      setLocation(null);
      return;
    }

    setIsCanadianCurriculum(false);
    setLocation(value);
  };

  return (
    <Field className={twJoin(location?.type === "international" && "opacity-50")}>
      <Label>
        <Typography type={"h3"} as={"h3"}>
          Curriculum
        </Typography>
      </Label>

      <RadioGroup
        onChange={updateLocation}
        value={isCanadianCurriculum ? canadianCurriculum : location?.type === "curriculum" ? location : null}
        by="name"
      >
        {curriculum
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((loc) => (
            <Radio key={loc.id} value={loc}>
              {loc.name}
            </Radio>
          ))}
      </RadioGroup>
    </Field>
  );
}

function UndergraduateAdmissionRequirementsProgramField() {
  type UndergraduateProgramWithSearchScore = UndergraduateProgram & { score?: number };

  const { program, programs, setProgram } = useContext(UndergraduateAdmissionRequirementsFormContext);

  const search = useFuzzySearch({
    schema: {
      id: "string",
      title: "string",
      tags: "string[]",
    },
    data: programs,
    stemming: true,
    plugins: [pluginQPS()],
  });

  const [query, setQuery] = useState<string>("");

  const filtered = useMemo(() => {
    if (!query) {
      return programs as UndergraduateProgramWithSearchScore[];
    }

    const results = search({
      term: query,
      properties: ["title", "tags"],
      boost: {
        title: 4,
      },
      tolerance: 2,
    });

    return results.hits.map((hit) => {
      return {
        ...hit.document,
        score: hit.score,
      } as UndergraduateProgramWithSearchScore;
    });
  }, [query, search, programs]);

  const grouped = useMemo(() => {
    if (query) {
      const sections: { degree: string; group: UndergraduateProgramWithSearchScore[] }[] = [];

      // Only group adjacent matches so degree headings never override search rank.
      for (const program of [...filtered].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))) {
        for (const degree of program.degree ?? []) {
          const previous = sections.at(-1);
          if (previous?.degree === degree.title) {
            previous.group.push(program);
          } else {
            sections.push({ degree: degree.title, group: [program] });
          }
        }
      }

      return sections;
    }

    const grouped = new Map<string, UndergraduateProgramWithSearchScore[]>();

    for (const program of filtered) {
      for (const degree of program.degree ?? []) {
        if (grouped.has(degree.title)) {
          grouped.get(degree.title)?.push(program);
        } else {
          grouped.set(degree.title, [program]);
        }
      }
    }

    return grouped
      .entries()
      .toArray()
      .map(([key, value]) => ({ degree: key, group: value }))
      .sort((a, b) => {
        const aStartsWithBachelor = a.degree.toLowerCase().startsWith("bachelor");
        const bStartsWithBachelor = b.degree.toLowerCase().startsWith("bachelor");

        if (aStartsWithBachelor && !bStartsWithBachelor) return -1;
        if (!aStartsWithBachelor && bStartsWithBachelor) return 1;

        return a.degree.localeCompare(b.degree);
      });
  }, [filtered, query]);

  return (
    <Field>
      <Label>
        <Typography type={"h3"} as={"h2"}>
          I am interested in studying
        </Typography>
      </Label>

      <Autocomplete
        value={program}
        multiple={false}
        onClose={() => setQuery("")}
        onChange={(p) => {
          setProgram(p);
        }}
        immediate
      >
        <AutocompleteInput
          as="input"
          autoComplete="off"
          placeholder="Search by title or keywords, ex. Computer Science, Engineering, etc."
          onChange={(event) => setQuery(event.target.value.toLowerCase())}
          displayValue={(selected: UndergraduateProgram | null) => selected?.title ?? ""}
        />

        <AutocompleteOptions anchor="bottom" className="max-h-50!">
          {grouped.map(({ degree, group }, sectionIndex) => {
            return (
              <Fragment key={`${degree}-${sectionIndex}`}>
                <div className="peer uofg-degree-title p-2 w-full text-grey-dark font-bold border-y border-grey-dark">
                  {degree}
                </div>

                {group.map((p, index) => (
                  <AutocompleteOption
                    key={p.id}
                    value={p}
                    className={twJoin("pl-6 border-grey-light border-b", index === 0 && "scroll-m-10")}
                  >
                    {p.title}
                  </AutocompleteOption>
                ))}
              </Fragment>
            );
          })}
        </AutocompleteOptions>
      </Autocomplete>
    </Field>
  );
}

export default function UndergraduateAdmissionRequirementsForm({
  studentTypes,
  locations,
  programs,
  isDomesticOnly,
}: UndergraduateAdmissionRequirementsFormProps) {
  const router = useRouter();

  const [studentType, setStudentType] = useState<UndergraduateAdmissionStudentType | null>(null);
  const [location, setLocation] = useState<UndergraduateAdmissionLocation | null>(null);
  const [program, setProgram] = useState<UndergraduateProgram | null>(null);
  const [isCanadianCurriculum, setIsCanadianCurriculum] = useState<boolean>(false);

  const [isPending, startTransition] = useTransition();

  const onSubmit: SubmitEventHandler<HTMLFormElement> = (e) => {
    e.preventDefault();

    if (!studentType || !location || !program) {
      return;
    }

    // Hard-coded fallback for DVM
    if (Array.isArray(program.degree) && program.degree.some((degree) => degree.id === "5225")) {
      startTransition(() => {
        router.push("/ovc/dvm-program-application/");
      });

      return;
    }

    let url = "/programs/undergraduate/requirements";

    if (studentType.path) {
      url += `/${studentType.path.replace(UNDERGRADUATE_ADMISSION_STUDENT_TYPE_NODE_PATH, "")}`;
    } else {
      console.error(`Student type path is missing for ${studentType.name}`);
    }

    if (location.path) {
      url += `/${location.path.replace(UNDERGRADUATE_ADMISSION_LOCATIONS_NODE_PATH, "")}`;
    } else {
      console.error(`Location path is missing for ${location.name}`);
    }

    if (program.path) {
      url += `/${program.path.replace(UNDERGRADUATE_PROGRAMS_NODE_PATH, "")}`;
    } else {
      console.error(`Program path is missing for ${program.title}`);
    }

    startTransition(() => {
      router.push(url);
    });
  };

  if (isPending) {
    return (
      <div className="fixed top-0 left-0 w-screen z-10000 h-screen bg-white flex items-center justify-center">
        <LoadingIndicator />
      </div>
    );
  }

  return (
    <UndergraduateAdmissionRequirementsFormContext.Provider
      value={{
        studentTypes,
        studentType,
        setStudentType,

        locations,
        location,
        setLocation,

        programs,
        program,
        setProgram,

        isCanadianCurriculum,
        setIsCanadianCurriculum,
      }}
    >
      {isDomesticOnly && (
        <Info color="red">
          <Typography type="body" as="p" className="m-0 font-bold">
            This page is for students who are applying within Canada. For all students applying outside of Canada,
            please visit the{" "}
            <LinkComponent href="https://www.uoguelph.ca/admission/undergraduate/international/requirements/">
              International Undergraduate Admission Requirements
            </LinkComponent>{" "}
            page.
          </Typography>
        </Info>
      )}

      <form className="w-full flex flex-col max-w-225" onSubmit={onSubmit}>
        <UndergraduateAdmissionRequirementsStudentTypeField />

        {isDomesticOnly ? (
          <UndergraduateAdmissionRequirementsLocationDomesticField />
        ) : (
          <UndergraduateAdmissionRequirementsLocationField />
        )}

        <UndergraduateAdmissionRequirementsProgramField />

        <Button type="submit" disabled={!studentType || !location || !program || isPending} className="w-fit mt-8">
          View Requirements
        </Button>
      </form>
    </UndergraduateAdmissionRequirementsFormContext.Provider>
  );
}
