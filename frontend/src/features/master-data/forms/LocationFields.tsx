import { MaterialField } from '../../../components/forms/MaterialField'
import { AddressLookup } from './AddressLookup'
import { InputField, type FieldsProps } from './fields'
import { locationTypeLabels } from '../types'
export function LocationFields(props: FieldsProps) {
  return <><MaterialField className="md-field" label={<>Tipo de local *</>}><select required value={String(props.values.location_type ?? 'OTHER')} onChange={e => props.set('location_type', e.target.value)}>{Object.entries(locationTypeLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></MaterialField>
    <InputField {...props} label="CNPJ / CPF" field="tax_id" maxLength={20} />
    <InputField {...props} label="CEP" field="postal_code" maxLength={20} /><InputField {...props} label="Logradouro" field="street" maxLength={200} />
    <InputField {...props} label="Número" field="number" maxLength={30} /><InputField {...props} label="Complemento" field="complement" maxLength={120} />
    <InputField {...props} label="Bairro" field="district" maxLength={120} /><InputField {...props} label="Cidade" field="city" maxLength={120} />
    <InputField {...props} label="UF" field="state" maxLength={2} /><InputField {...props} label="País (sigla)" field="country" maxLength={2} required />
    <AddressLookup {...props} />
    <InputField {...props} label="Latitude" field="latitude" type="number" /><InputField {...props} label="Longitude" field="longitude" type="number" />
    <InputField {...props} label="Contato" field="contact_name" /><InputField {...props} label="Telefone" field="contact_phone" maxLength={30} />
  </>
}
