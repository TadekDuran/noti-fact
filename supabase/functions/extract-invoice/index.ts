import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import pdf from "npm:pdf-parse@1.1.1/lib/pdf-parse.js"
import { createClient } from "npm:@supabase/supabase-js@2"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// 1. Inicializamos el cliente de Supabase con permisos de administrador (Service Role)
const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '' // Esta variable ya viene configurada por defecto en Supabase
)

// --- FUNCIONES CON RESPONSABILIDAD ÚNICA ---

// Función exclusiva para extraer los datos del texto
function extraerDatosFactura(text: string) {
  const nroRegex = /Nro:\s*[A-Z0-9]+-(\d{8})/i
  const clienteRegex = /Cliente:\s*([^\n\r]+)/i
  
  const nroMatch = text.match(nroRegex)
  const clienteMatch = text.match(clienteRegex)

  return {
    nroFactura: nroMatch ? nroMatch[1] : null,
    nombreCliente: clienteMatch ? clienteMatch[1].trim() : null
  }
}

// Función exclusiva para subir a Storage
async function subirArchivoStorage(uint8Array: Uint8Array, nombreArchivo: string) {
  // Generamos un nombre único para evitar colisiones (ej: fac_12345678_171234567.pdf)
  const pathStorage = `${Date.now()}_${nombreArchivo}`

  const { data, error } = await supabaseAdmin.storage
    .from('facturas_pdf')
    .upload(pathStorage, uint8Array, {
      contentType: 'application/pdf',
      upsert: false // No sobrescribir si ya existe
    })

  if (error) throw new Error(`Error subiendo a Storage: ${error.message}`)
  
  return data.path // Retornamos la ruta del archivo en el bucket
}

// --- SERVIDOR PRINCIPAL ---
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const formData = await req.formData()
    const file = formData.get('file') as File
    if (!file) throw new Error("No se ha enviado ningún archivo")

    const arrayBuffer = await file.arrayBuffer()
    const uint8Array = new Uint8Array(arrayBuffer)

    // PASO 1: Extraer texto del PDF
    const pdfData = await pdf(uint8Array)
    const text = pdfData.text

    // PASO 2: Extraer variables usando la función pura
    const { nroFactura, nombreCliente } = extraerDatosFactura(text)

    if (!nroFactura) {
      throw new Error("No se pudo extraer el número de factura del PDF")
    }

    // PASO 3: Subir el archivo a Supabase Storage
    // Usamos el número de factura en el nombre para fácil identificación
    const nombreArchivo = `factura_${nroFactura}.pdf`
    const storagePath = await subirArchivoStorage(uint8Array, nombreArchivo)

    // PASO 4: Devolver la respuesta al Frontend
    return new Response(
      JSON.stringify({ 
        success: true, 
        data: {
          nro_factura: nroFactura,
          cliente: nombreCliente,
          storage_path: storagePath, // El frontend usará esto luego para guardarlo en la DB
          original_filename: file.name 
        }
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    )

  } catch (error: any) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    )
  }
})