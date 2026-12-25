"use client";

import type { ReactNode } from "react";
import { StudentSelectForm } from "~/components/features/forms";
import { Input, Textarea } from "~/components/primitives";
import { foreignTextLang } from "~/components/v2/primitives/ForeignText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";

const messages = defineMessages({
  ko: {
    profileStudent: "프로필 학생",
    profileStudentDescription: "학생을 프로필 이미지로 설정할 수 있어요",
    profileStudentPlaceholder: "프로필 학생 선택",
    studentSearch: "학생 이름으로 검색",
    friendCode: "친구 코드",
    friendCodeDescription: "8자리 영문자",
    friendCodePlaceholder: "[소셜] > [친구] > [ID 카드] 에서 확인",
    username: "닉네임",
    usernameDescription: "4~20글자의 영숫자 및 _ 기호",
    usernamePlaceholder: "닉네임 입력",
    bio: "자기소개",
    bioDescription: "100글자까지 작성할 수 있어요",
    bioPlaceholder: "자기소개 입력",
  },
  en: {
    profileStudent: "Profile Student",
    profileStudentDescription: "You can use a student as your profile picture.",
    profileStudentPlaceholder: "Select a profile student",
    studentSearch: "Search by student name",
    friendCode: "Friend Code",
    friendCodeDescription: "8 letters",
    friendCodePlaceholder: "Find it on your in-game ID Card",
    username: "Username",
    usernameDescription: "4–20 letters, numbers, or underscores",
    usernamePlaceholder: "Enter a username",
    bio: "Bio",
    bioDescription: "Up to 100 characters",
    bioPlaceholder: "Tell others about yourself",
  },
});

type ProfileStudent = {
  uid: string;
  name: string;
  nameLang?: GameTextLanguage;
  altNames?: string[];
  order: number;
};

type Profile = {
  username: string;
  profileStudentId: string | null;
  friendCode: string | null;
  bio: string | null;
};

type ProfileEditorProps = {
  students: ProfileStudent[];
  initialData?: Partial<Profile>;
  profileVisibilityField?: ReactNode;
  growthVisibilityField?: ReactNode;
  error?: {
    form?: string;
    username?: string;
    friendCode?: string;
    bio?: string;
  };
};

export default function ProfileEditor({
  students,
  initialData,
  profileVisibilityField,
  growthVisibilityField,
  error,
}: ProfileEditorProps) {
  const language = useSiteLanguage();
  const text = messages[language];
  const initialProfileStudentId = initialData?.profileStudentId
    ? students.find(({ uid }) => initialData.profileStudentId === uid)?.uid
    : undefined;

  const profileStudentField = (
    <StudentSelectForm
      label={text.profileStudent}
      name="profileStudentId"
      description={text.profileStudentDescription}
      students={students}
      initialStudentUids={initialProfileStudentId ? [initialProfileStudentId] : undefined}
      placeholder={text.profileStudentPlaceholder}
      searchPlaceholder={text.studentSearch}
      className="max-w-none"
      containerClassName="mt-0 mb-0"
    />
  );

  const friendCodeField = (
    <Input
      label={text.friendCode}
      type="text"
      name="friendCode"
      defaultValue={initialData?.friendCode ?? undefined}
      description={text.friendCodeDescription}
      placeholder={text.friendCodePlaceholder}
      error={error?.friendCode}
      className="max-w-none md:max-w-md"
    />
  );

  return (
    <div className="space-y-6">
      {error?.form ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error.form}
        </p>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <Input
          label={text.username}
          type="text"
          name="username"
          defaultValue={initialData?.username}
          description={text.usernameDescription}
          placeholder={text.usernamePlaceholder}
          error={error?.username}
          required
          className="max-w-none"
        />
        {profileVisibilityField ?? profileStudentField}
      </div>

      {growthVisibilityField ? (
        <div className="grid gap-6 md:grid-cols-2">
          {profileStudentField}
          {growthVisibilityField}
        </div>
      ) : profileVisibilityField ? (
        <div className="grid gap-6 md:grid-cols-2">
          {profileStudentField}
          {friendCodeField}
        </div>
      ) : null}

      {growthVisibilityField || !profileVisibilityField ? friendCodeField : null}

      <Textarea
        label={text.bio}
        name="bio"
        defaultValue={initialData?.bio ?? undefined}
        lang={foreignTextLang(initialData?.bio ?? "", language)}
        description={text.bioDescription}
        error={error?.bio}
        placeholder={text.bioPlaceholder}
        rows={4}
        className="min-h-36 resize-y md:min-h-40"
      />
    </div>
  );
}
