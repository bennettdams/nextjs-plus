import { e2eRoutes } from "../routes";
import { fields } from "./schema";

export default function Page() {
  return (
    <form method="post" action={e2eRoutes.formDataApi.href()} encType="multipart/form-data">
      <label>
        Done
        <input name={fields.done} type="checkbox" />
      </label>
      <label>
        Labels
        <select name={fields.labels} multiple>
          <option>work</option>
          <option>home</option>
        </select>
      </label>
      <label>
        Due
        <input name={fields.due} type="date" />
      </label>
      <label>
        Reminder
        <input name={fields.reminder} />
      </label>
      <label>
        Hours
        <input name={fields.hours} />
      </label>
      <label>
        Priority
        <input name={fields.priority} type="number" step="any" />
      </label>
      <label>
        Attachment
        <input name={fields.attachment} type="file" />
      </label>
      <button>Submit</button>
    </form>
  );
}
