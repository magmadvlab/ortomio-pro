import {control} from './FarmProfileForm'

export function NotebookBbchField(){
  return <label className="block">Fase fenologica BBCH (00–99)
    <input className={control} name="bbchStage" type="text" inputMode="numeric" pattern="[0-9]{1,2}" maxLength={2}/>
  </label>
}
