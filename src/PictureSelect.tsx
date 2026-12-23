import { MenuPicture } from "./MenuPicture";
import { ALL_PICTURE_LABELS, type PictureName } from "./pictures";

/** Picks one of the drawn pictures from `pictures`, showing the one picked beside the list. */
export function PictureSelect<Name extends PictureName>({
  id,
  label,
  pictures,
  value,
  onChange,
}: {
  id?: string;
  label?: string;
  pictures: readonly Name[];
  value: Name;
  onChange: (picture: Name) => void;
}) {
  return (
    <span className="picture-select">
      <MenuPicture name={value} size={48} />
      <select id={id} aria-label={label} value={value} onChange={(event) => onChange(event.target.value as Name)}>
        {pictures.map((picture) => (
          <option key={picture} value={picture}>
            {ALL_PICTURE_LABELS[picture]}
          </option>
        ))}
      </select>
    </span>
  );
}
