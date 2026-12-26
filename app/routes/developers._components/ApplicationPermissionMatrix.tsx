import { Checkbox } from "~/components/v2/primitives/Checkbox";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { API_SELECTABLE_SCOPE_RESOURCES, type ApiScope, normalizeApiScopes } from "~/domain/mollulog-api-spec";
import { getApiScopeText } from "~/locales/api-scope-messages";
import { messages as permissionTableMessages } from "~/messages/developers/permission-table";

/**
 * The permission table of an API key or an app: one row per kind of data, a read and a write column. Each checked
 * scope is submitted as a `scope` value. A write scope includes its read scope, so choosing it checks and locks read.
 */
export function ApplicationPermissionMatrix({
  scopes,
  onChange,
  error,
  idPrefix = "application",
}: {
  scopes: ApiScope[];
  onChange: (scopes: ApiScope[]) => void;
  error?: string;
  idPrefix?: string;
}) {
  const language = useSiteLanguage();
  const t = permissionTableMessages[language];
  const scopeText = getApiScopeText(language);
  const errorId = `${idPrefix}-scopes-error`;
  const checkboxProps = {
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? errorId : undefined,
  };
  const set = (scope: ApiScope, checked: boolean) =>
    onChange(normalizeApiScopes(checked ? [...scopes, scope] : scopes.filter((granted) => granted !== scope)));

  return (
    <fieldset className="@container space-y-2" aria-describedby={error ? errorId : undefined} aria-invalid={Boolean(error)}>
      <legend className="text-sm font-semibold">{t.legend}</legend>
      <table className="w-full max-w-md border-separate border-spacing-y-1 text-sm">
        <thead>
          <tr className="text-left text-xs font-semibold text-v2-fg-tertiary">
            <th className="pb-2" scope="col">
              {t.data}
            </th>
            <th className="w-18 pb-2 text-center @max-[24rem]:[&:lang(en)]:w-12" scope="col">
              {t.read}
            </th>
            <th className="w-18 pb-2 text-center @max-[24rem]:[&:lang(en)]:w-12" scope="col">
              {t.write}
            </th>
          </tr>
        </thead>
        <tbody>
          {API_SELECTABLE_SCOPE_RESOURCES.map((resource) => {
            const writeScope: ApiScope | null = resource.write;
            const read = scopes.includes(resource.read);
            const write = writeScope !== null && scopes.includes(writeScope);
            const { label, description } = scopeText.resource(resource);
            return (
              <tr key={resource.resource}>
                <th className="rounded-l-md bg-v2-inset py-2.5 pl-3 text-left font-medium" scope="row">
                  {label}
                  <span className="block text-xs font-normal text-v2-fg-secondary [&:lang(en)]:text-pretty">{description}</span>
                </th>
                <td className="bg-v2-inset py-2.5 text-center">
                  {write ? <input type="hidden" name="scope" value={resource.read} /> : null}
                  <div className="flex justify-center">
                    <Checkbox
                      id={`${idPrefix}-scope-${resource.resource}-read`}
                      name="scope"
                      value={resource.read}
                      checked={read || write}
                      disabled={write}
                      onCheckedChange={(checked) => set(resource.read, checked)}
                      {...checkboxProps}
                    >
                      <span className="sr-only">{t.readLabel({ resource: label })}</span>
                    </Checkbox>
                  </div>
                </td>
                {writeScope === null ? (
                  <td
                    className="rounded-r-md bg-v2-inset py-2.5 text-center text-v2-fg-tertiary"
                    aria-label={t.noWrite}
                  >
                    –
                  </td>
                ) : (
                  <td className="rounded-r-md bg-v2-inset py-2.5 text-center">
                    <div className="flex justify-center">
                      <Checkbox
                        id={`${idPrefix}-scope-${resource.resource}-write`}
                        name="scope"
                        value={writeScope}
                        checked={write}
                        onCheckedChange={(checked) => set(writeScope, checked)}
                        {...checkboxProps}
                      >
                        <span className="sr-only">{t.writeLabel({ resource: label })}</span>
                      </Checkbox>
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {error ? (
        <p id={errorId} className="text-sm font-medium text-v2-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
